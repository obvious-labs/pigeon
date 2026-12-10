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
import { getOrCreateSubscription } from '@/data-access/billing';
import { getOrganization } from '@/data-access/workspace';
import {
  createAmiDecision,
  createAmiDraft,
  createAmiFacts,
  getActiveDraft,
  getConversation,
  getPigeonholeById,
  listMessages,
  listOrganizationsWithCatchupWork,
  listSortedWithoutDraft,
  listUnsorted,
  markDraftSendAlone,
  recordActivity,
  setConversationSort,
} from '@/data-access/inbox';

import { listHouseRules } from '@/data-access/ami';
import { CredentialDecryptionError } from '@/core/connectors/crypto';
import { stripDashes, typographicPass } from '@/integrations/ami/gateway';
import { sortDetailLine } from './copy';
import { amiMayDraft, amiSendsAlone, effectiveAutonomy } from './autonomy';
import { latestOpenCustomerMessage, transcriptFromRows } from '@/core/shared/thread';

/** W-30: below this confidence Ami does not draft. */
const CONFIDENCE_FLOOR = 60;

/**
 * The source the product-help facts carry (the Dec 10 tracing rule): the
 * hard-coded paragraph is the docs' own answers, so a draft that drew on
 * it cites "Pigeon docs" like any other grounding fact. The URL is the
 * repository's docs index — duplicated here because core cannot import
 * the site's links module (the layer rule).
 */
export const PIGEON_DOCS_URL = 'https://github.com/obvious-labs/pigeon/tree/main/docs';
export const PIGEON_DOCS_SOURCE = 'pigeon-docs';

/**
 * How the pipeline was invoked (audit A-10): `arrival` is intake and the
 * catch-up cron — the pipeline may act with the hole's full autonomy,
 * including sending alone at Send. `ask` is the Ask-Ami button (W-25,
 * W-37): the person asked for a starting point, so the draft fills the
 * composer and never sends, whatever the hole's level.
 */
export type AnswerMode = 'arrival' | 'ask';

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
 * Attempt what Ami can first (W-4, W-22): ground a reply in whatever the
 * connected tools return before drafting. One connector down downgrades
 * the context; it does not stop the draft. Both reply paths — the intake
 * pipeline and the visitor chat — gather facts through here, so a
 * connector the chat path can use never depends on which edge asked.
 */
export async function gatherFacts(
  ami: AmiModel,
  conversationId: string,
  query: string,
): Promise<Array<{ source: string; text: string; sourceUrl?: string }>> {
  const facts: Array<{ source: string; text: string; sourceUrl?: string }> = [];
  for (const provider of ['stripe', 'github', 'notion'] as LookupProvider[]) {
    try {
      const found = await ami.lookup({ provider, query });
      for (const fact of found) {
        facts.push({
          source: fact.provider,
          text: fact.summary,
          ...(fact.sourceUrl ? { sourceUrl: fact.sourceUrl } : {}),
        });
      }
    } catch (error) {
      // Reported, not swallowed: the draft proceeds on what it has.
      console.warn(`ami answer: ${provider} lookup failed for ${conversationId}`, error);
    }
  }
  return facts;
}

/**
 * Answer one conversation. Never throws on a model fault — the caller
 * (intake edge or cron) keeps going and the catch-up cron re-runs this
 * conversation when the model is back (W-33).
 */
export async function answerConversation(
  db: AnyDb,
  ami: AmiModel,
  input: { organizationId: string; conversationId: string; now?: Date; mode?: AnswerMode },
): Promise<AnswerResult> {
  const mode: AnswerMode = input.mode ?? 'arrival';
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
  // Reservedness is the hole's identity (its slug), not its stored level:
  // a legacy Draft only on a reserved hole must not open the gate (the
  // Dec 10 production finding on #247).
  // W-7, ask mode only: the person pressed "Ask Ami for a starting point"
  // on a thread they own — including a handed-off one. Ami still refuses
  // to SEND (mode 'ask' can never send alone below), but it drafts from
  // the full thread — the person's own reply included — instead of
  // refusing and leaving them with nothing. Arrival mode keeps the
  // absolute refusal: nothing Ami does on arrival may touch a handoff.
  const handoffOrForbidden =
    conversationRow.handoffReason || !amiMayDraft(effectiveAutonomy(hole.nameKey, hole.autonomy));
  if (mode === 'arrival' && handoffOrForbidden) {
    return { ok: true, outcome: 'skipped' };
  }
  // A-5: taken-over state — a person pressed "Take it from here", so Ami
  // stands down on this conversation entirely: no re-sort, no draft, no
  // send. The person owns the reply until they say otherwise.
  if (conversationRow.amiTakenOverAt) {
    return { ok: true, outcome: 'skipped' };
  }
  // A-5: a reply already inside its 10-second undo window is on its way
  // out under a person's approval. A new draft here would set it aside —
  // the screen said Sent, and nothing would ever go out.
  const activeDraft = await getActiveDraft(db, {
    organizationId: input.organizationId,
    conversationId: input.conversationId,
  });
  if (
    activeDraft?.status === 'pending_send' &&
    activeDraft.undoDeadline &&
    activeDraft.undoDeadline > now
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
  // One read feeds both the transcript and the open question: the draft
  // grounds on the full thread (W-7) but answers only the customer's
  // latest unanswered message (AMI-2, PR #285 retest) — a person's reply
  // to an earlier question in the same thread is that question answered.
  const messageRows = await listMessages(db, input.organizationId, conversationRow.id);
  const text = transcriptFromRows(conversationRow.subject, messageRows);
  const openQuestion = latestOpenCustomerMessage(messageRows);
  if (mode === 'ask') {
    // Asking for a draft must not re-sort the conversation. The
    // person was looking at it where arrival put it (95% in its hole); a
    // fresh sort here moved it under them (78% elsewhere) as a side
    // effect of their own button press. The stored sort governs: the
    // draft is written from the hole arrival chose, at the confidence
    // arrival recorded. A conversation that never got a sort (asked
    // straight from the unsorted pile) drafts in the hole it sits in,
    // at the floor, because the person asked for the starting point
    // themselves.
    confidence = conversationRow.sortConfidence ?? CONFIDENCE_FLOOR;
    sortedIntoId = hole.id;
  } else {
    try {
      const outcome = await ami.sort({
        conversationId: conversationRow.id,
        text,
      });
      confidence = outcome.confidence;
      sortedIntoId = outcome.pigeonholeId;
      // The detail line speaks the hole's name (#281), resolved from the
      // workspace's own rows before the sort commits.
      const sortedHole = await getPigeonholeById(db, input.organizationId, outcome.pigeonholeId);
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
          detail: sortDetailLine(sortedHole?.name ?? null, outcome.confidence),
        });
      });
    } catch (error) {
      // W-33: the message still arrived; the catch-up cron re-runs the
      // pipeline when the model is back. The fault is reported, not swallowed.
      console.warn(`ami answer: model down for ${conversationRow.id}`, error);
      return { ok: false, reason: 'model_down' };
    }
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

  const autonomy = effectiveAutonomy(destination.nameKey, destination.autonomy);
  // W-29/W-46: a hole at Never Ami or No reply gets no draft — including
  // the hole the message just landed in, not only the one it started in.
  // The slug decides reservedness, not the stored level (the Dec 10
  // production finding on #247).
  if (!amiMayDraft(autonomy)) {
    return { ok: true, outcome: 'skipped' };
  }
  try {
    // Facts first (W-22): whatever the lookups return grounds the draft.
    const facts = await gatherFacts(ami, conversationRow.id, text);

    // W-44: the rules are read here, per draft — a rule added a moment ago
    // binds this draft, with nothing cached between messages.
    const rules = await listHouseRules(db, input.organizationId);
    const draftOutcome = await ami.draft({
      conversationId: conversationRow.id,
      text,
      context: facts.map((fact) => ({
        provider: fact.source as LookupProvider,
        summary: fact.text,
      })),
      houseRules: rules.map((rule) => rule.text),
      ...(openQuestion ? { openQuestion: openQuestion.body } : {}),
    });
    // Draft, facts and log line commit together: a draft without its
    // grounding facts would show the composer a body nothing supports.
    // Q-5 and Q-10 ride the edge like the visitor chat path does: a test
    // double or a future adapter may skip the gateway's own pass, so the
    // inbox edge guarantees the words — dashes flat, quotes curled, code
    // and addresses untouched — before the person reads or sends them.
    const draft = await db.transaction(async (tx) => {
      const created = await createAmiDraft(tx, {
        organizationId: input.organizationId,
        conversationId: conversationRow.id,
        body: typographicPass(stripDashes(draftOutcome.text)),
      });
      // The Dec 10 tracing rule: when the draft drew on the adapter's own
      // product-help paragraph (PR #249's hard-coded copy), those steps
      // are recorded as facts too — source "Pigeon docs" — so the
      // evidence card shows what the draft's words stand on, the same as
      // a connector fact.
      await createAmiFacts(tx, [
        ...facts.map((fact) => ({
          draftId: created.id,
          source: fact.source,
          text: fact.text,
          ...(fact.sourceUrl ? { sourceUrl: fact.sourceUrl } : {}),
        })),
        ...(draftOutcome.productHelpSteps ?? []).map((step) => ({
          draftId: created.id,
          source: PIGEON_DOCS_SOURCE,
          text: step,
          sourceUrl: PIGEON_DOCS_URL,
        })),
      ]);
      await recordActivity(tx, {
        organizationId: input.organizationId,
        conversationId: conversationRow.id,
        action: 'drafted',
        actorType: 'ami',
      });
      if (amiSendsAlone(autonomy) && mode === 'arrival') {
        // W-28: at Send, Ami sends alone — no person taps anything first.
        // The pending-send stamp and the decision record ride the same
        // transaction: a sent_alone draft without its decision is a send
        // nobody can account for. A-10: the Ask-Ami button never lands
        // here — its `ask` mode falls through to a plain draft that fills
        // the composer and waits for the person, whatever the level
        // (W-25, W-37).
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
 * missing a sort — and over every sorted conversation that never got its
 * draft, because a transient model fault after the sort commits used to
 * leave the lost draft silent and permanent. Called by the catch-up cron;
 * each conversation's fault is its own.
 */
export async function answerUnsortedConversations(
  db: AnyDb,
  ami: AmiModel,
  organizationId: string,
  now?: Date,
): Promise<{ sorted: number; skipped: number; failed: number }> {
  const unsorted = await listUnsorted(db, organizationId);
  // W-33's other half: conversations whose sort committed but whose draft
  // leg hit a model fault — without this, a transient gateway failure is a
  // silent, permanent lost draft (the sort hides the row from listUnsorted).
  const undrafted = await listSortedWithoutDraft(db, organizationId);
  let sorted = 0;
  let skipped = 0;
  let failed = 0;
  for (const conversationRow of [...unsorted, ...undrafted]) {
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
 * with conversations waiting on Ami — unsorted ones (the model was down at
 * intake) and sorted-but-undrafted ones (the sort committed, then the draft
 * leg hit a transient model fault; without the retry the lost draft is
 * silent and permanent). The model is built per workspace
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
  const organizationIds = await listOrganizationsWithCatchupWork(db);
  let sorted = 0;
  let skipped = 0;
  let failed = 0;
  for (const organizationId of organizationIds) {
    try {
      const result = await answerUnsortedConversations(
        db,
        await buildAmi(organizationId),
        organizationId,
      );
      sorted += result.sorted;
      skipped += result.skipped;
      failed += result.failed;
    } catch (error) {
      failed += 1;
      if (error instanceof CredentialDecryptionError) {
        console.error('ami catch-up: credential decryption failed', {
          organizationId: error.organizationId,
          kind: error.kind,
          reason: error.reason,
        });
      } else {
        console.error(
          `ami catch-up: workspace ${organizationId} failed; retries next cycle.`,
          error,
        );
      }
    }
  }
  return { workspaces: organizationIds.length, sorted, skipped, failed };
}
