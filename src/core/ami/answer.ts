/**
 * The answer pipeline (W-19's other half, W-22, W-28, W-30, W-33): for one
 * conversation, sort with confidence, respect the hole's confidence floor
 * and autonomy level, check the facts, and leave a draft — or send alone
 * at Send autonomy. A model failure leaves the conversation unsorted for
 * the catch-up cron (W-33): nothing half-written.
 */
import type { AnyDb } from '@/data-access/types';
import type { AmiModel, LookupProvider } from '@/integrations/ami/types';
import type { PlanId } from '@/integrations/billing/types';
import { canAmiWork } from '@/core/billing/conversations';
import { HANDOFF_HOLE_NAME_KEY } from '@/core/conversations/visitor';
import { getOrCreateSubscription } from '@/data-access/billing';
import { getOrganization } from '@/data-access/workspace';
import {
  createAmiDecision,
  createAmiDraft,
  createAmiFacts,
  getConversation,
  getPigeonholeById,
  listOrganizationsWithUnsorted,
  listUnsorted,
  markDraftSendAlone,
  recordActivity,
  setConversationSort,
} from '@/data-access/inbox';

import { listHouseRules } from '@/data-access/ami';
import { amiMayDraft, amiSendsAlone, parseAutonomyLevel } from './autonomy';

/** W-30: below this confidence Ami does not draft. */
const CONFIDENCE_FLOOR = 60;

export type AnswerResult =
  | { ok: true; outcome: 'sorted' | 'drafted' | 'sent_alone' | 'no_draft' | 'skipped' | 'paused' }
  | { ok: false; reason: 'model_down' | 'missing' };

/**
 * What the Ask-Ami button tells the person (W-44's honesty note): only a
 * real draft is success; a model outage says so instead of wearing the
 * conflict card's "That can't be done now"; a refusal or a skipped call
 * (paused hole, paused Ami, no draft above the floor) is the conflict card.
 */
export function askAmiOutcome(
  result: AnswerResult,
): 'ok' | 'cant_be_done' | 'model_down' | 'not_found' {
  if (!result.ok) {
    return result.reason === 'model_down' ? 'model_down' : 'not_found';
  }
  return result.outcome === 'drafted' || result.outcome === 'sent_alone' ? 'ok' : 'cant_be_done';
}

/**
 * Answer one conversation. Never throws on a model fault — the caller
 * (intake edge or cron) keeps going and the catch-up cron re-runs this
 * conversation when the model is back (W-33).
 */
export async function answerConversation(
  db: AnyDb,
  ami: AmiModel,
  input: { organizationId: string; conversationId: string; now?: Date },
): Promise<AnswerResult> {
  const now = input.now ?? new Date();
  const conversationRow = await getConversation(db, input.organizationId, input.conversationId);
  if (!conversationRow) {
    return { ok: false, reason: 'missing' };
  }
  const hole = await getPigeonholeById(db, input.organizationId, conversationRow.pigeonholeId);
  if (!hole) {
    throw new Error(`conversation ${input.conversationId} names a missing pigeonhole`);
  }
  // W-29: prices, contracts and legal matters always go to a person, and a
  // hole at Never Ami or No reply never gets a draft — whatever the level.
  // A thread already sitting in the Needs a human hole is a handoff the
  // visitor or a promise made: never sorted again and never drafted for
  // (W-3, retest defect 7) — Trypigeon tuned that hole to Draft only, and
  // an unsorted empty handoff was sorted and drafted here because of it.
  if (
    conversationRow.handoffReason ||
    hole.nameKey === HANDOFF_HOLE_NAME_KEY ||
    !amiMayDraft(parseAutonomyLevel(hole.autonomy))
  ) {
    return { ok: true, outcome: 'skipped' };
  }
  // The leash (W-9, W-10): Ami works only after setup released it.
  const org = await getOrganization(db, input.organizationId);
  if (!org?.setupFinishedAt) {
    return { ok: true, outcome: 'skipped' };
  }
  // W-67: past Fledgling's limit Ami pauses — the message arrived, and
  // the conversation stays unsorted for the catch-up path to re-run when
  // the count starts again or the workspace moves to Flock.
  const billingRow = await getOrCreateSubscription(db, input.organizationId);
  if (
    !canAmiWork({
      plan: billingRow.plan as PlanId,
      conversationsUsed: billingRow.conversationsUsed,
    })
  ) {
    return { ok: true, outcome: 'paused' };
  }
  let confidence: number;
  let sortedIntoId: string;
  try {
    const outcome = await ami.sort({
      conversationId: conversationRow.id,
      text: conversationRow.subject,
    });
    confidence = outcome.confidence;
    sortedIntoId = outcome.pigeonholeId;
    // The sort and its log line commit together or not at all (W-33): a
    // half-applied sort would leave a sorted conversation with no line.
    await db.transaction(async (tx) => {
      await setConversationSort(tx, {
        organizationId: input.organizationId,
        conversationId: conversationRow.id,
        pigeonholeId: outcome.pigeonholeId,
        sortConfidence: outcome.confidence,
      });
      await recordActivity(tx, {
        organizationId: input.organizationId,
        conversationId: conversationRow.id,
        action: 'sorted',
        actorType: 'ami',
        detail: `Sorted into ${outcome.pigeonholeId}, ${outcome.confidence}% sure.`,
      });
    });
  } catch (error) {
    // W-33: the message still arrived; the catch-up cron re-runs the
    // pipeline when the model is back. The fault is reported, not swallowed.
    console.warn(`ami answer: model down for ${conversationRow.id}`, error);
    return { ok: false, reason: 'model_down' };
  }

  // W-46: the level that acts on this message is the destination hole's —
  // the hole the sort actually chose — read fresh after the sort commits.
  // The pre-sort row's level governs only whether Ami touches the
  // conversation at all; using it for the draft made a just-changed level
  // miss the very message that landed in that hole.
  const destination = await getPigeonholeById(db, input.organizationId, sortedIntoId);
  if (!destination) {
    // The sort committed into a hole that no longer exists; drafting under
    // another hole's rules would be a guess, so none is written.
    return { ok: true, outcome: 'skipped' };
  }

  // W-43's logged promise ("Messages are still sorted, and nothing is
  // drafted or sent") is enforced here: a paused workspace sorts on, but
  // no draft is written and nothing goes out until someone resumes Ami.
  if (org.amiPausedAt != null) {
    return { ok: true, outcome: 'skipped' };
  }

  // W-30: under the confidence floor (default 60) Ami drafts nothing.
  const floor = destination.confidenceThreshold ?? CONFIDENCE_FLOOR;
  if (confidence < floor) {
    return { ok: true, outcome: 'no_draft' };
  }

  const autonomy = parseAutonomyLevel(destination.autonomy);
  // W-29/W-46: a hole at Never Ami or No reply gets no draft — including
  // the hole the message just landed in, not only the one it started in.
  if (!amiMayDraft(autonomy)) {
    return { ok: true, outcome: 'skipped' };
  }
  try {
    // Facts first (W-22): whatever the lookups return grounds the draft.
    const facts: Array<{ source: string; text: string }> = [];
    for (const provider of ['stripe', 'github', 'notion'] as LookupProvider[]) {
      try {
        const found = await ami.lookup({
          provider,
          query: conversationRow.subject,
        });
        for (const fact of found) {
          facts.push({ source: fact.provider, text: fact.summary });
        }
      } catch (error) {
        // One connector down downgrades the context; it does not stop the
        // draft. The failure is reported, not swallowed.
        console.warn(`ami answer: ${provider} lookup failed for ${conversationRow.id}`, error);
      }
    }

    // W-44: the rules are read here, per draft — a rule added a moment ago
    // binds this draft, with nothing cached between messages.
    const rules = await listHouseRules(db, input.organizationId);
    const draftOutcome = await ami.draft({
      conversationId: conversationRow.id,
      text: conversationRow.subject,
      context: facts.map((fact) => ({
        provider: fact.source as LookupProvider,
        summary: fact.text,
      })),
      houseRules: rules.map((rule) => rule.text),
    });
    // Draft, facts and log line commit together: a draft without its
    // grounding facts would show the composer a body nothing supports.
    const draft = await db.transaction(async (tx) => {
      const created = await createAmiDraft(tx, {
        organizationId: input.organizationId,
        conversationId: conversationRow.id,
        body: draftOutcome.text,
      });
      await createAmiFacts(
        tx,
        facts.map((fact) => ({ draftId: created.id, source: fact.source, text: fact.text })),
      );
      await recordActivity(tx, {
        organizationId: input.organizationId,
        conversationId: conversationRow.id,
        action: 'drafted',
        actorType: 'ami',
      });
      if (amiSendsAlone(autonomy)) {
        // W-28: at Send, Ami sends alone — no person taps anything first.
        // The pending-send stamp and the decision record ride the same
        // transaction: a sent_alone draft without its decision is a send
        // nobody can account for.
        await markDraftSendAlone(tx, {
          organizationId: input.organizationId,
          draftId: created.id,
          now,
        });
        await createAmiDecision(tx, {
          draftId: created.id,
          autonomy,
          confidence,
          actedOn: 'sent_alone',
        });
        return { id: created.id, alone: true as const };
      }
      await createAmiDecision(tx, {
        draftId: created.id,
        autonomy,
        confidence,
        actedOn: 'drafted',
      });
      return { id: created.id, alone: false as const };
    });
    if (draft.alone) {
      return { ok: true, outcome: 'sent_alone' };
    }
    return { ok: true, outcome: 'drafted' };
  } catch (error) {
    console.warn(`ami answer: draft failed for ${conversationRow.id}`, error);
    return { ok: false, reason: 'model_down' };
  }
}

/**
 * Ami catches up (W-33): re-run the pipeline over every conversation still
 * missing a sort. Called by the catch-up cron; each conversation's fault
 * is its own.
 */
export async function answerUnsortedConversations(
  db: AnyDb,
  ami: AmiModel,
  organizationId: string,
  now?: Date,
): Promise<{ sorted: number; skipped: number; failed: number }> {
  const unsorted = await listUnsorted(db, organizationId);
  let sorted = 0;
  let skipped = 0;
  let failed = 0;
  for (const conversationRow of unsorted) {
    const result = await answerConversation(db, ami, {
      organizationId,
      conversationId: conversationRow.id,
      now,
    });
    if (result.ok && result.outcome !== 'paused') sorted += 1;
    else if (result.ok) skipped += 1;
    else failed += 1;
  }
  return { sorted, skipped, failed };
}

/**
 * The catch-up cron's sweep (W-33): run the pipeline over every workspace
 * with conversations Ami has not sorted. The model is built per workspace
 * (its model sorts into that workspace's real pigeonholes); the pipeline
 * itself — the plan cap, the setup leash, the hole's autonomy and
 * confidence floor, the honest activity rows — is this file's own
 * `answerConversation`, unchanged, so the catch-up passes exactly the
 * gates live intake passes.
 */
export async function answerUnsortedEverywhere(
  db: AnyDb,
  buildAmi: (organizationId: string) => Promise<AmiModel>,
): Promise<{
  workspaces: number;
  sorted: number;
  skipped: number;
  failed: number;
}> {
  const organizationIds = await listOrganizationsWithUnsorted(db);
  let sorted = 0;
  let skipped = 0;
  let failed = 0;
  for (const organizationId of organizationIds) {
    const result = await answerUnsortedConversations(
      db,
      await buildAmi(organizationId),
      organizationId,
    );
    sorted += result.sorted;
    skipped += result.skipped;
    failed += result.failed;
  }
  return { workspaces: organizationIds.length, sorted, skipped, failed };
}
