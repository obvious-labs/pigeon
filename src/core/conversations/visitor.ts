/**
 * The visitor chat domain (track 14): a conversation started from the
 * embedded widget, authorized by the connector's site allow-list and key
 * (C-10), answered by Ami when the hole's autonomy is Send (C-7), handed to
 * a person on request (C-8), and answered by email when the visitor left an
 * address and closed the page (C-9).
 *
 * Visitor-specific functions live here, beside the team conversation domain;
 * the shared queue, detail and revision modules a team builder relies on are
 * consumed, never rewritten.
 */
import { randomUUID } from 'node:crypto';

import { chatSubjectFromText } from './subject';
import { HANDOFF_RULE_WORDS, handoffReasonFor, type HandoffReason } from '@/core/shared/handoff';
import {
  addMessage,
  createAmiDecision,
  createAmiDraft,
  createAmiFacts,
  createConversation,
  getConnectorByWidgetKey,
  getConversation,
  getConversationByVisitorToken,
  getCustomer,
  getLatestDraftForConversation,
  getMemberByUser,
  getPigeonholeById,
  getPigeonholeByNameKey,
  getUserById,
  hasLoggedDetail,
  listAllowedWidgetSites,
  listMessages,
  markIdenticalDraftsSent,
  moveConversationState,
  recordActivity,
  setConversationSort,
  setCustomerEmail,
  upsertHandoffNote,
  upsertVisitorCustomer,
} from '@/data-access/inbox';
import { listPigeonholes } from '@/data-access/setup';
import { getOrganization } from '@/data-access/workspace';
import { sortDetailLine } from '@/core/ami/copy';
import { readingModeForWorkspace } from '@/core/ami/connectors';
import { getOrCreateSubscription } from '@/data-access/billing';
import { recordConversationStarted } from '@/core/billing/service';
import { canAmiWork } from '@/core/billing/conversations';
import type { PlanId } from '@/integrations/billing/types';
// Ami's holding line (W-28) lives beside the header chip's words in copy.ts
// (HR-1): the chip may promise only what this line promised.
import { HOLDING_LINE } from './copy';
import { listHouseRules } from '@/data-access/ami';
import type { AnyDb } from '@/data-access/types';
import { getEnv, type Env } from '@/env';
import { autoJoinFlock, clusterHunches } from '@/core/flocks/service';
import { normalizeSiteOrigin } from '@/core/connectors/copy';
import { ChatReplyEmail } from '@/emails/customer';
import { renderEmail } from '@/emails/render';
import { createAmiModel } from '@/integrations/ami';
import type { AmiModel } from '@/integrations/ami/types';
import { createEmailConnector } from '@/integrations/email';
import type { EmailConnector } from '@/integrations/email/types';
import { gmailConnectorForWorkspace } from '@/core/flocks/connectors';
import type { GmailConnector } from '@/integrations/gmail/types';
import { resolveAdapterMode } from '@/integrations/modes';
import { realVisitorEmail } from '@/core/shared/visitor-identity';
import { firstNameOf } from '@/core/shared/names';
import { and, eq } from 'drizzle-orm';

import { conversation } from '@/db/schema';
import type { amiDraft, pigeonhole } from '@/db/schema';
import { gatherFacts, PIGEON_DOCS_SOURCE, PIGEON_DOCS_URL } from '@/core/ami/answer';
import { latestOpenCustomerMessage, transcriptFromRows } from '@/core/shared/thread';
import { amiMayDraft, amiSendsAlone, effectiveAutonomy } from '@/core/ami/autonomy';
import type { LookupProvider } from '@/integrations/ami/types';
import { stripDashes, typographicPass } from '@/integrations/ami/gateway';
import { findNeedsHumanHole } from './intake-handoff';

/** The hole a visitor chat lands in when the model's sort names no hole. */
const DEFAULT_HOLE_NAME_KEY = 'how-to';

/**
 * The hosted product's sign-up answer (NA-1, the Dec 10
 * owner walk): the one knowledge fact the widget answering path carries
 * beyond the connector lookups — "hi how do i sign up", asked twice on
 * the public site, got "I do not know this one". The answer is the build
 * owner's direction: opening Pigeon, the hosted product, at its sign-in
 * address. Not a handoff — a fact the draft answers from directly.
 *
 * Its scope is the deployment's, never the model's: the answer is true
 * only where this deployment serves the hosted product's own site. The
 * marker is the same one the site launcher's gate reads (DB-5):
 * SITE_WIDGET_KEY is the hosted product's own widget key — the hosted
 * deployment sets it, a fork does not. Preview deployments of the hosted
 * project carry the fact too, so a builder walk reads the exact words;
 * local dev, sandbox and CI carry none. A self-hoster's widget answers
 * about their own workspace, so it passes no hosted fact at all.
 */
const HOSTED_SIGNUP_FACT =
  'Signing up: Pigeon is the hosted product. To use it, open ' +
  'https://trypigeon.app/sign-in and sign in or create an account.';

/**
 * The knowledge the widget answering path passes to the draft, given the
 * deployment's identity. Pure so the scope is testable without env vars.
 */
function visitorKnowledgeFacts(env: Pick<Env, 'appEnv' | 'siteWidgetKey'>): string[] {
  if (env.siteWidgetKey === undefined) {
    return [];
  }
  if (env.appEnv !== 'production' && env.appEnv !== 'preview') {
    return [];
  }
  return [HOSTED_SIGNUP_FACT];
}

/**
 * Test hook for the knowledge scope (the env.ts pattern): undefined
 * restores the deployment's own judgment from getEnv(). getEnv caches per
 * process, so a db test cannot flip process.env — the hook flips the
 * decision instead.
 */
let visitorKnowledgeScopeOverride: Pick<Env, 'appEnv' | 'siteWidgetKey'> | undefined;
export function setVisitorKnowledgeScopeForTests(
  scope: Pick<Env, 'appEnv' | 'siteWidgetKey'> | undefined,
): void {
  visitorKnowledgeScopeOverride = scope;
}

/** The knowledge facts this deployment's widget honestly carries. */
function knowledgeForThisDeployment(): string[] {
  return visitorKnowledgeFacts(visitorKnowledgeScopeOverride ?? getEnv());
}
// The handed-off hole resolves through findNeedsHumanHole (both built-in
// key spellings); the keys agent owns normalizing the writers (W-2).
/** The activity detail that marks C-9's email as already sent. */
const FALLBACK_SENT_DETAIL = 'the team reply went out by email after the visitor left the chat';

/**
 * The Ami model a route uses when no test supplies one (billing's pattern).
 * The real model needs the gateway credentials and the workspace's
 * pigeonholes to sort against — the bare `createAmiModel(mode)` call here
 * threw the missing-key error on every widget send in production even with
 * the variables set (T7, 2026-12-08). Exported for the sorting sandbox's
 * server action, which builds the same model (W-48).
 */
export async function defaultAmiModel(db: AnyDb, organizationId: string): Promise<AmiModel> {
  const env = getEnv();
  const holes = await listPigeonholes(db, organizationId);
  return createAmiModel(resolveAdapterMode(env), undefined, {
    apiKey: env.aiGatewayApiKey,
    model: env.aiGatewayModel,
    pigeonholes: holes.map((hole) => ({
      id: hole.id,
      name: hole.name,
      description: hole.description,
    })),
    // The workspace's what-Ami-reads choice (issue #333): the widget's
    // visitor messages redact like every other model path.
    readingMode: readingModeForWorkspace(await getOrganization(db, organizationId)),
  });
}

/** The email connector a route uses when no test supplies one. */
function defaultEmailConnector(): EmailConnector {
  return createEmailConnector(resolveAdapterMode(getEnv()));
}

/** Refusal copy for every unauthorized widget start (C-10). */
export const NOT_SET_UP_COPY = 'This chat is not set up';

/** One chat message as the widget renders it, oldest first. */
interface VisitorChatMessage {
  id: string;
  /** visitor | ami | person — the bubble style follows it. */
  role: 'visitor' | 'ami' | 'person';
  body: string;
  createdAt: string;
  /**
   * The sender's first name on a person reply (the "Your reply to Viktor"
   * pattern): the widget names the bubble, so a person's words are never
   * attributed to Ami. Undefined for visitor and Ami messages.
   */
  senderName?: string;
}

/** What the send and the poll return: the thread and whose turn it is. */
export interface VisitorChatState {
  conversationId: string;
  /** 'ami' while Ami holds the thread; 'person' once it is handed off. */
  phase: 'ami' | 'person';
  /** The hole person's first name once the chat is handed off (C-8). */
  personName?: string;
  messages: VisitorChatMessage[];
  /**
   * Whether the conversation's sent reply carried the refund the draft
   * offered and the person approved (W-39's honesty rule at the widget):
   * the visitor's reply toast reads the refund words only when this is
   * true, exactly as the team-side sent banner does.
   */
  personReplyRefunded: boolean;
}

/** Why the widget refuses a chat — each kind gets its own words (C-10). */
export type VisitorRefusal = 'not_set_up' | 'not_allowed';

/** Authorized, or the refusal the widget screen shows (C-10). */
export type VisitorAuthorization =
  { ok: true; organizationId: string } | { ok: false; reason: VisitorRefusal };

/**
 * The site check behind C-10: the workspace's connected chat-widget
 * connector must carry the snippet's key, and the requesting origin must be
 * on its allow-list. The origin is the host page's, taken from the Referer
 * header server-side, never from a body the host page controls.
 */
export async function authorizeVisitorSite(
  db: AnyDb,
  input: { widgetKey: string | undefined; origin: string | undefined },
): Promise<VisitorAuthorization> {
  if (input.widgetKey === undefined || input.widgetKey === '') {
    return { ok: false, reason: 'not_set_up' };
  }
  // The key names the workspace: exactly one connector carries it.
  const connectorRow = await getConnectorByWidgetKey(db, input.widgetKey);
  if (!connectorRow || connectorRow.state !== 'connected') {
    return { ok: false, reason: 'not_set_up' };
  }
  // The allow-list rows hold what saveWidgetSites stored — bare hosts
  // ("app.example.com"), the Connectors page's normalization, with the
  // scheme, path and port stripped. Compare the request's origin through
  // that same normalization; comparing full origins against bare hosts
  // matched nothing the UI saved and refused every visitor (T9 walk).
  const requestedSite = normalizeSiteOrigin(input.origin ?? '');
  if (!requestedSite) {
    return { ok: false, reason: 'not_allowed' };
  }
  const allowed = await listAllowedWidgetSites(db, connectorRow.id);
  if (!allowed.some((site) => normalizeSiteOrigin(site) === requestedSite)) {
    return { ok: false, reason: 'not_allowed' };
  }
  return { ok: true, organizationId: connectorRow.organizationId };
}

/** The hole a visitor chat lands in when the model's sort names no hole. */
async function resolveSortedHole(
  db: AnyDb,
  organizationId: string,
  sortedId: string,
): Promise<typeof pigeonhole.$inferSelect> {
  // The double sorts to a pigeonhole id; the seeded holes are addressed by
  // name key, so an id that matches no row resolves as a key instead.
  const byKey = await getPigeonholeByNameKey(
    db,
    organizationId,
    sortedId.replace(/_/g, '-').toLowerCase(),
  );
  if (byKey) {
    return byKey;
  }
  const byId = await getPigeonholeById(db, organizationId, sortedId);
  if (byId) {
    return byId;
  }
  const fallback = await getPigeonholeByNameKey(db, organizationId, DEFAULT_HOLE_NAME_KEY);
  if (!fallback) {
    throw new Error(`no ${DEFAULT_HOLE_NAME_KEY} pigeonhole in workspace ${organizationId}`);
  }
  return fallback;
}

/**
 * A visitor message sent from the widget: the first message files the chat
 * (A-8: the conversation row is stored BEFORE Ami sorts it, so a model
 * failure leaves the chat in the inbox — unsorted, held — instead of a 503
 * with nothing filed), then the sort moves it; the reply follows the hole's
 * leash (C-7 at Send, the holding line otherwise) under the same gates the
 * answer pipeline enforces (A-9: Ami paused, the handoff rule, the
 * confidence floor). At Fledgling's limit (W-67) the chat still arrives —
 * but lands unsorted and gets the holding line instead of a draft, until
 * the count starts again.
 */
export async function sendVisitorMessage(
  db: AnyDb,
  ami: AmiModel | undefined,
  input: { organizationId: string; visitorToken: string; text: string },
): Promise<VisitorChatState> {
  const model = ami ?? (await defaultAmiModel(db, input.organizationId));
  const existing = await getConversationByVisitorToken(
    db,
    input.organizationId,
    input.visitorToken,
  );
  // W-67: the meter, not the widget, decides whether Ami works this send.
  const billingRow = await getOrCreateSubscription(db, input.organizationId);
  const paused = !canAmiWork({
    plan: billingRow.plan as PlanId,
    conversationsUsed: billingRow.conversationsUsed,
  });
  let sortFailed = false;
  const started = existing
    ? { row: existing, sortFailed: false }
    : await startVisitorConversation(db, model, input, { paused });
  const conversationRow = started.row;
  sortFailed = started.sortFailed;

  await addMessage(db, {
    id: randomUUID(),
    conversationId: conversationRow.id,
    organizationId: input.organizationId,
    direction: 'incoming',
    channel: 'chat',
    body: input.text,
  });

  // Flock seams (K-3, K-5): the visitor's message can auto-join an open
  // flock and joins Ami's hunch sample. A failure here never fails the
  // chat itself.
  try {
    await autoJoinFlock(db, {
      organizationId: input.organizationId,
      conversationId: conversationRow.id,
      messageText: input.text,
      channel: 'chat',
    });
  } catch (error) {
    console.error('flock auto-join failed.', error);
  }
  try {
    await clusterHunches(db, { organizationId: input.organizationId });
  } catch (error) {
    console.error('hunch clustering failed.', error);
  }
  // The hole is re-read after the sort may have moved the conversation
  // (A-8): the leash that answers this message is the destination hole's.
  const reread = await getConversation(db, input.organizationId, conversationRow.id);
  if (!reread) {
    throw new Error(`conversation ${conversationRow.id} vanished between write and read`);
  }
  const hole = await getPigeonholeById(db, input.organizationId, reread.pigeonholeId);
  if (!hole) {
    throw new Error(`conversation ${conversationRow.id} names a missing pigeonhole`);
  }
  // The leash (W-28) and the house rules (W-44) are read per message: Send
  // answers at once under the current rules, anything else holds with the
  // standing line.
  await replyWithinLeash(db, model, {
    organizationId: input.organizationId,
    conversation: reread,
    text: input.text,
    hole,
    paused,
    // A model that just failed the sort will fail the draft too; the
    // holding line is the honest reply (A-8), not a second 503.
    sortFailed,
  });

  return readVisitorChat(db, input.organizationId, conversationRow.id, input.visitorToken);
}

/** The first message: the conversation row is stored FIRST (A-8 — a model
 *  failure leaves the chat filed and unsorted, never a 503 with nothing
 *  in the inbox), then Ami's sort moves it — unless the meter pauses Ami
 *  (W-67) or the sort fails, in which case the chat waits unsorted in the
 *  default hole for the catch-up path. Counted on the meter either way. */
async function startVisitorConversation(
  db: AnyDb,
  ami: AmiModel,
  input: { organizationId: string; visitorToken: string; text: string },
  opts: { paused: boolean },
): Promise<{ row: typeof conversation.$inferSelect; sortFailed: boolean }> {
  const customerRow = await upsertVisitorCustomer(db, input.organizationId, input.visitorToken);
  const fallback = await getPigeonholeByNameKey(db, input.organizationId, DEFAULT_HOLE_NAME_KEY);
  if (!fallback) {
    throw new Error(`no ${DEFAULT_HOLE_NAME_KEY} pigeonhole in workspace ${input.organizationId}`);
  }
  // A-8: the row exists before the model is asked. Every path after this
  // point leaves a conversation in the inbox.
  let created = await createConversation(db, {
    id: randomUUID(),
    organizationId: input.organizationId,
    pigeonholeId: fallback.id,
    customerId: customerRow.id,
    subject: chatSubjectFromText(input.text),
    status: 'needs_you',
    visitorToken: input.visitorToken,
  });
  try {
    await recordConversationStarted(db, input.organizationId);
  } catch (error) {
    console.error('conversation counting failed.', error);
  }
  if (opts.paused) {
    // W-67: no Ami work past the limit — the chat waits unsorted in the
    // default hole for the catch-up path when the count starts again.
    return { row: created, sortFailed: false };
  }
  try {
    const outcome = await ami.sort({ conversationId: created.id, text: input.text });
    const hole = await resolveSortedHole(db, input.organizationId, outcome.pigeonholeId);
    // The sort, its stamp and its log line commit together; the row
    // already exists, so a failure here leaves the chat filed and
    // unsorted (W-33's shape — the same guarantee the answer pipeline's
    // sort carries). The line is what makes a classifier question
    // ("did the model sort here?") answerable from the log: without it
    // a chat sort leaves no record of its destination hole, and a later
    // handoff reads as if the sort itself chose it (Dec 10 production
    // test: the Needs-a-human row carried a How-to sort's stamp and the
    // log held only the handoff line).
    await db.transaction(async (tx) => {
      await setConversationSort(tx, {
        organizationId: input.organizationId,
        conversationId: created.id,
        pigeonholeId: hole.id,
        sortConfidence: outcome.confidence,
      });
      await recordActivity(tx, {
        organizationId: input.organizationId,
        conversationId: created.id,
        action: 'sorted',
        actorType: 'ami',
        detail: sortDetailLine(hole.name, outcome.confidence),
      });
    });
    created = { ...created, pigeonholeId: hole.id, sortConfidence: outcome.confidence };
    return { row: created, sortFailed: false };
  } catch (error) {
    // A-8: the model is down, not the chat. The conversation stays in the
    // default hole, unsorted, for the catch-up path; the reply below is
    // the holding line. Reported, not swallowed.
    console.warn(`visitor chat: model down for ${created.id}`, error);
    return { row: created, sortFailed: true };
  }
}

/**
 * The holding reply (W-3): Ami's line that promises a person will follow up
 * is a promise the rest of the product must keep — so wherever it goes out,
 * the conversation moves to the handoff hole with a reason at the same
 * moment, in one transaction. The queue then shows the thread a person
 * owes, the detail's promised-reply chip lights, and the answer pipeline's
 * handoff gate stops Ami from touching it again. The move is idempotent:
 * a second holding reply on an already-handed-off thread rewrites the same
 * state and logs the sent line it actually sent.
 */
async function fileHoldingReply(
  db: AnyDb,
  input: {
    organizationId: string;
    conversation: typeof conversation.$inferSelect;
    handoffHoleId: string | undefined;
    /** The deterministic rule's own reason (W-29): a price/contract/legal
     *  handoff names the rule it tripped, not a generic step-back. */
    reasonOverride?: HandoffReason;
  },
): Promise<void> {
  // Once a person has replied, the thread is theirs (retest defect 3): no
  // Ami line rides on the visitor's follow-up, whatever the hole's leash
  // says — the quiet rule must respect a person's reply, not only the
  // handoff marker.
  const prior = await listMessages(db, input.organizationId, input.conversation.id);
  if (prior.some((row) => row.direction === 'outgoing' && row.sentByType === 'user')) {
    return;
  }
  await db.transaction(async (tx) => {
    // W-3: the promise and the move commit together — a holding line on a
    // conversation still sitting in How-to is exactly the production bug:
    // the visitor saw "a person will follow up", the queue showed "Sent by
    // Ami", and nobody was told a reply was owed.
    if (input.handoffHoleId) {
      await moveConversationState(tx, {
        organizationId: input.organizationId,
        conversationId: input.conversation.id,
        pigeonholeId: input.handoffHoleId,
        status: 'needs_you',
        // W-3: the reason distinguishes this handoff from a visitor's tap:
        // Ami promised the follow-up, so the queue shows who owes it. But a
        // thread already sitting in the handoff hole keeps its own reason —
        // a visitor's tap records none (build-owner decision, PR #199), and
        // a follow-up on that thread must not manufacture a step-back after
        // the fact.
        handoffReason:
          input.conversation.pigeonholeId === input.handoffHoleId
            ? input.conversation.handoffReason
            : (input.reasonOverride ?? input.conversation.handoffReason ?? 'ami_stepped_back'),
      });
    }
    await addMessage(tx, {
      id: randomUUID(),
      conversationId: input.conversation.id,
      organizationId: input.organizationId,
      direction: 'outgoing',
      channel: 'chat',
      body: HOLDING_LINE,
      sentByType: 'ami',
      // The row is Ami's voice but not an answer — the persisted
      // marker the queue row reads, so the list shows "Ami stepped back"
      // and never mistakes this handoff for a send while scanning.
      isHoldingReply: true,
    });
    // CK-4: the promise writes its note in the same transaction, so the
    // "handed to a human, with notes" stat counts this handoff too.
    // Retest defect 2: the note names the rule it tripped — a
    // price/contract/legal handoff carries the rule's own words, Ami's
    // own step back the step-back words — and "The facts" carry the
    // visitor's words, never a repeat of the cut-off subject.
    const lastIncoming = prior.filter((row) => row.direction === 'incoming').at(-1);
    const noteReason = handoffReasonFor({
      subject: input.conversation.subject ?? '',
      latestIncomingBody: lastIncoming?.body ?? null,
    });
    await upsertHandoffNote(tx, {
      organizationId: input.organizationId,
      conversationId: input.conversation.id,
      theRule: noteReason
        ? HANDOFF_RULE_WORDS
        : 'Ami promised a person would follow up; a person owes the reply.',
      theFacts: lastIncoming?.body ?? input.conversation.subject ?? '',
      holdingReplySentAt: new Date(),
      holdingReplyBody: HOLDING_LINE,
    });
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: input.conversation.id,
      action: 'handed_off',
      actorType: 'ami',
      detail: 'promised a person will follow up in the chat',
    });
  });
}

/** Ami's answer follows the hole's leash: Send answers at once (C-7) — but
 *  never past the meter's limit (W-67), never while Ami is paused (W-43),
 *  never on a handed-off conversation, and never below the hole's
 *  confidence floor (W-30) — the same gates the answer pipeline enforces
 *  (A-9). CH-1: at Draft only and Ask first Ami drafts and waits for a
 *  person to send it, exactly what the sort tester promises — the email
 *  pipeline's behavior (W-28), not a handoff to Needs a human. Anything
 *  else holds with the standing line. */
async function replyWithinLeash(
  db: AnyDb,
  ami: AmiModel,
  input: {
    organizationId: string;
    conversation: typeof conversation.$inferSelect;
    text: string;
    hole: typeof pigeonhole.$inferSelect;
    paused?: boolean;
    sortFailed?: boolean;
  },
): Promise<void> {
  // A-9: the gate set matches answerConversation's — paused workspace
  // (W-43), handoff rule (W-29), confidence floor (W-30), autonomy (W-28).
  const org = await getOrganization(db, input.organizationId);
  const floor = input.hole.confidenceThreshold ?? 60;
  const sortedBelowFloor =
    input.conversation.sortConfidence !== null && input.conversation.sortConfidence < floor;
  const mayDraft = amiMayDraft(effectiveAutonomy(input.hole.nameKey, input.hole.autonomy));
  // W-29/A-3 at the chat edge: prices, contracts and legal matters always
  // go to a person, whatever the hole's leash says — the same
  // deterministic guard email intake runs before Ami is ever asked
  // (intake-handoff.ts). A visitor asking for a refund gets the handoff,
  // never an ungated answer.
  const topicReason = handoffReasonFor({
    subject: input.conversation.subject ?? '',
    latestIncomingBody: input.text,
  });
  const gated =
    input.paused ||
    input.sortFailed === true ||
    org?.amiPausedAt != null ||
    input.conversation.handoffReason != null ||
    sortedBelowFloor ||
    topicReason != null ||
    !mayDraft;
  if (gated) {
    // W-3: the holding promise moves the thread to the handoff hole in the
    // same transaction, so the queue owes a person the reply the words
    // already promised. A rule tripped by this message names itself
    // (retest defect 2): the reason and the note carry the rule's words.
    const handoffHole = await findNeedsHumanHole(db, input.organizationId);
    await fileHoldingReply(db, {
      organizationId: input.organizationId,
      conversation: input.conversation,
      handoffHoleId: handoffHole?.id,
      reasonOverride: topicReason ?? undefined,
    });
    return;
  }
  // W-44: the rules are read here, per message — a rule added a moment ago
  // binds this reply, with nothing cached between messages.
  const rules = await listHouseRules(db, input.organizationId);
  // W-4: attempt what Ami can first — the FULL thread (the person's reply
  // included, W-7) and whatever the connected tools return — before
  // drafting. The production bug handed a How-to off without ever
  // attempting it: the chat path drafted from the visitor's last sentence
  // with empty context. AMI-2 (PR #285 retest): the draft grounds on the
  // full thread but answers only the visitor's latest unanswered message,
  // so a question already answered later in the thread stays answered.
  const messageRows = await listMessages(db, input.organizationId, input.conversation.id);
  const transcript = transcriptFromRows(input.conversation.subject, messageRows);
  const openQuestion = latestOpenCustomerMessage(messageRows);
  const facts = await gatherFacts(ami, input.conversation.id, transcript);
  // A model that fails the draft holds with the standing line, never a 503
  // (the A-8 shape, extended to the draft call): the visitor still gets an
  // honest promise, the thread lands in the queue, and a person answers.
  let outcome: { text: string; productHelpSteps?: string[] };
  try {
    outcome = await ami.draft({
      conversationId: input.conversation.id,
      text: transcript,
      context: facts.map((fact) => ({
        provider: fact.source as LookupProvider,
        summary: fact.text,
      })),
      houseRules: rules.map((rule) => rule.text),
      ...(openQuestion ? { openQuestion: openQuestion.body } : {}),
      // NA-4 (the Dec 10 owner walk): the widget speaks to a visitor on the public
      // site — the draft answers in visitor terms, never member how-to.
      audience: 'site_visitor',
      // NA-1 (the Dec 10 owner walk): the hosted sign-up fact, only where this
      // deployment is the hosted product (the scope is the deployment's).
      visitorKnowledge: knowledgeForThisDeployment(),
    });
  } catch (error) {
    console.warn(`visitor chat: model draft failed for ${input.conversation.id}`, error);
    const handoffHole = await findNeedsHumanHole(db, input.organizationId);
    await fileHoldingReply(db, {
      organizationId: input.organizationId,
      conversation: input.conversation,
      handoffHoleId: handoffHole?.id,
    });
    return;
  }
  // Q-5's backstop at the chat edge: the draft path strips in the gateway,
  // but a test double or a future adapter may not — no dash reaches the
  // visitor or the composer whatever wrote the words. The typographic pass
  // rides along for the same reason: Ami's words curl (Q-10) at the last
  // edge before the visitor, whatever produced them.
  const text = typographicPass(stripDashes(outcome.text));
  const autonomy = effectiveAutonomy(input.hole.nameKey, input.hole.autonomy);
  const confidence = input.conversation.sortConfidence ?? 60;
  if (!amiSendsAlone(autonomy)) {
    // CH-1: Draft only and Ask first store the reply as a pending draft the
    // person sends — the sort tester's promise ("Ami writes a draft and
    // waits for a person to send it."). No holding line, no handoff: the
    // thread stays in its sorted hole. The draft, its grounding facts and
    // the log line commit together, the answer pipeline's shape (W-22).
    await db.transaction(async (tx) => {
      const created = await createAmiDraft(tx, {
        organizationId: input.organizationId,
        conversationId: input.conversation.id,
        body: text,
      });
      await createAmiFacts(tx, [
        ...facts.map((fact) => ({
          draftId: created.id,
          source: fact.source,
          text: fact.text,
          ...(fact.sourceUrl ? { sourceUrl: fact.sourceUrl } : {}),
        })),
        ...(outcome.productHelpSteps ?? []).map((step) => ({
          draftId: created.id,
          source: PIGEON_DOCS_SOURCE,
          text: step,
          sourceUrl: PIGEON_DOCS_URL,
        })),
      ]);
      await recordActivity(tx, {
        organizationId: input.organizationId,
        conversationId: input.conversation.id,
        action: 'drafted',
        actorType: 'ami',
      });
      // W-28: the decision record rides the draft, the answer pipeline's
      // shape — a draft without its decision is a draft nobody can
      // account for.
      await createAmiDecision(tx, {
        draftId: created.id,
        autonomy,
        confidence,
        actedOn: 'drafted',
      });
    });
    return;
  }
  // The reply, its log line and the identical-draft consumption commit
  // together or not at all. The gates above are the answer pipeline's
  // gate set (A-9) and the draft step ran on the full thread with its facts
  // (W-4, W-22); the sent body posts straight to the chat because W-32's
  // one-sent-draft index reserves the draft row for the dispatch pipeline
  // (the decision-record side of a chat send is the send-dispatch task's).
  // A pending draft carrying the same words — left there by a lower
  // autonomy or an earlier ask — is consumed in the same transaction, so
  // the composer cannot offer a second send of the sentence the visitor
  // just received.
  await db.transaction(async (tx) => {
    const sentAt = new Date();
    await addMessage(tx, {
      id: randomUUID(),
      conversationId: input.conversation.id,
      organizationId: input.organizationId,
      direction: 'outgoing',
      channel: 'chat',
      body: text,
      sentByType: 'ami',
    });
    await markIdenticalDraftsSent(tx, {
      organizationId: input.organizationId,
      conversationId: input.conversation.id,
      body: text,
      sentAt,
    });
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: input.conversation.id,
      action: 'sent',
      actorType: 'ami',
      detail: 'chat reply sent in the widget',
    });
  });
}

/** The Ami bubble a handoff leaves in the chat, naming the hole's person. */
function handoffChatLine(personFirstName: string | undefined, visitorWroteWords: boolean): string {
  const who = personFirstName ?? 'the team';
  // The empty handoff (retest defect 8) carries nothing to pass along, so
  // the words must not claim words the visitor never sent.
  if (!visitorWroteWords) {
    return `Of course. I have let ${who} know you would like a person; they will follow up here.`;
  }
  return `Of course. I have passed this to ${who} with everything so far, so you will not need to repeat yourself.`;
}

/**
 * The subject of a thread a visitor opens by choosing "Talk to a person"
 * before writing anything: the tapped control is the visitor's only
 * utterance, and the row says so plainly (retest defect 7) — no customer
 * words exist to carry, so the row never reads as if it held them.
 */
const EMPTY_HANDOFF_SUBJECT = 'Asked for a person, no message yet';

/**
 * The empty-state handoff (customer.html: "Choose Talk to a person at any
 * time"): the thread opens directly in Needs a human, owned by the
 * visitor's token, with no visitor message and no Ami sort to run.
 */
async function startVisitorHandoff(
  db: AnyDb,
  organizationId: string,
  visitorToken: string,
  hole: typeof pigeonhole.$inferSelect,
): Promise<typeof conversation.$inferSelect> {
  const customerRow = await upsertVisitorCustomer(db, organizationId, visitorToken);
  return createConversation(db, {
    id: randomUUID(),
    organizationId,
    pigeonholeId: hole.id,
    customerId: customerRow.id,
    subject: EMPTY_HANDOFF_SUBJECT,
    status: 'needs_you',
    visitorToken,
  });
}

/**
 * "Talk to a person" (C-8): the conversation moves to Needs a human by its
 * name key, the handoff is logged, and Ami's chat-side line promises a
 * person's answer. With no conversation yet (the visitor has not sent
 * anything), the thread opens in Needs a human instead. The visitor keeps
 * polling the same thread; a person's reply through the conversation
 * domain arrives in it.
 */
export async function handVisitorToPerson(
  db: AnyDb,
  input: { organizationId: string; visitorToken: string; conversationId?: string },
): Promise<VisitorChatState> {
  const hole = await findNeedsHumanHole(db, input.organizationId);
  if (!hole) {
    throw new Error(`no needs-a-human pigeonhole in workspace ${input.organizationId}`);
  }
  const conversationRow = input.conversationId
    ? await mustGetVisitorConversation(
        db,
        input.organizationId,
        input.conversationId,
        input.visitorToken,
      )
    : await startVisitorHandoff(db, input.organizationId, input.visitorToken, hole);
  if (input.conversationId) {
    await moveConversationState(db, {
      organizationId: input.organizationId,
      conversationId: conversationRow.id,
      pigeonholeId: hole.id,
      status: 'needs_you',
      // A visitor tap is not an Ami step-back, so no step-back reason
      // applies: record null and no reason chip renders (build-owner decision).
      handoffReason: null,
    });
  }
  const owner = hole.ownerId ? await getUserById(db, hole.ownerId) : undefined;
  const personName = owner?.name.split(' ')[0] ?? undefined;
  // Whether the visitor ever wrote a word on this thread — a re-tap on a
  // thread an earlier empty handoff created has a row but no visitor
  // message, and the line must not claim to carry words that do not exist
  // (retest defect 8).
  const priorRows = input.conversationId
    ? await listMessages(db, input.organizationId, conversationRow.id)
    : [];
  const visitorWroteWords = priorRows.some((row) => row.direction === 'incoming');
  // The handoff's message, its note and its log line commit together or not at all.
  const handoffLine = handoffChatLine(personName, visitorWroteWords);
  await db.transaction(async (tx) => {
    await addMessage(tx, {
      id: randomUUID(),
      conversationId: conversationRow.id,
      organizationId: input.organizationId,
      direction: 'outgoing',
      channel: 'chat',
      body: handoffLine,
      sentByType: 'ami',
      // W-3: the tap's line is Ami's voice but not an answer — the
      // same persisted marker the step-back writer stamps, so the queue
      // row reads "Ami stepped back" and never mistakes this handoff for
      // a send.
      isHoldingReply: true,
    });
    // CK-4/A-13: the note rides the same transaction, its holding reply
    // body paired with the line exactly — the body join the answered-alone
    // counts read, so the promise is never counted as an answer Ami sent
    // alone. The words follow the step-back writer's: a rule the visitor's
    // own words tripped names itself; otherwise the note says who owes the
    // reply. The facts carry the visitor's words when they wrote any —
    // never claimed words on an empty handoff (retest defect 8).
    const lastIncoming = priorRows.filter((row) => row.direction === 'incoming').at(-1);
    const noteReason = handoffReasonFor({
      subject: conversationRow.subject ?? '',
      latestIncomingBody: lastIncoming?.body ?? null,
    });
    await upsertHandoffNote(tx, {
      organizationId: input.organizationId,
      conversationId: conversationRow.id,
      theRule: noteReason
        ? HANDOFF_RULE_WORDS
        : 'The visitor asked for a person; a person owes the reply.',
      theFacts: lastIncoming?.body ?? conversationRow.subject ?? '',
      holdingReplySentAt: new Date(),
      holdingReplyBody: handoffLine,
    });
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: conversationRow.id,
      action: 'handed_off',
      actorType: 'ami',
      detail: `moved to ${hole.name} at the visitor's request`,
    });
  });
  return {
    ...(await readVisitorChat(db, input.organizationId, conversationRow.id, input.visitorToken)),
    personName,
  };
}

/** The visitor's conversation, undefined when the token does not own it. */
async function mustGetVisitorConversation(
  db: AnyDb,
  organizationId: string,
  conversationId: string,
  visitorToken: string,
): Promise<typeof conversation.$inferSelect> {
  const conversationRow = await getConversation(db, organizationId, conversationId);
  if (!conversationRow || conversationRow.visitorToken !== visitorToken) {
    throw new VisitorChatNotFoundError();
  }
  return conversationRow;
}

/** Thrown when a token reaches for a conversation it does not own. */
export class VisitorChatNotFoundError extends Error {
  constructor() {
    super('no visitor conversation for this token');
    this.name = 'VisitorChatNotFoundError';
  }
}

/**
 * Whether the conversation's sent reply carried a refund: the draft the
 * send dispatched must be sent, offer an amount, and carry the person's
 * tick — the same three facts send.ts refunds on (W-29, W-39). A plain
 * composer reply has no draft row, so it reads false.
 */
function sentReplyCarriedRefund(draft: typeof amiDraft.$inferSelect | undefined): boolean {
  return draft?.status === 'sent' && draft.refundApproved && draft.refundAmountCents !== null;
}

/**
 * The poll behind the widget's live thread: every message on the
 * conversation, gated on the visitor token, with roles the widget renders.
 */
export async function readVisitorChat(
  db: AnyDb,
  organizationId: string,
  conversationId: string,
  visitorToken: string,
): Promise<VisitorChatState> {
  const conversationRow = await mustGetVisitorConversation(
    db,
    organizationId,
    conversationId,
    visitorToken,
  );
  const [rows, hole, draft] = await Promise.all([
    listMessages(db, organizationId, conversationId),
    getPigeonholeById(db, organizationId, conversationRow.pigeonholeId),
    getLatestDraftForConversation(db, organizationId, conversationId),
  ]);
  const isHandedOff = hole?.nameKey === 'needs-a-human' || hole?.nameKey === 'needs_a_human';
  const owner = isHandedOff && hole?.ownerId ? await getUserById(db, hole.ownerId) : undefined;
  // Each person reply names its own sender (the "Your reply to Viktor"
  // pattern): the widget puts the name on the bubble, so a person's words
  // are never attributed to Ami. The hole owner is the fallback — a reply
  // sent before an owner change still reads a person, not a blank.
  const senderIds = [
    ...new Set(
      rows
        .filter((row) => row.direction === 'outgoing' && row.sentByType === 'user')
        .map((row) => row.sentByUserId)
        .filter((id): id is string => id !== null),
    ),
  ];
  const senderRows = await Promise.all(senderIds.map((id) => getUserById(db, id)));
  const senderNames = new Map(
    senderRows
      .filter((sender): sender is { id: string; name: string } => sender !== undefined)
      .map((sender) => [sender.id, firstNameOf(sender.name)] as const),
  );
  return {
    conversationId: conversationRow.id,
    phase: isHandedOff ? 'person' : 'ami',
    personName: owner?.name.split(' ')[0] ?? undefined,
    personReplyRefunded: sentReplyCarriedRefund(draft),
    messages: rows.map((row) => ({
      id: row.id,
      role:
        row.direction === 'incoming'
          ? ('visitor' as const)
          : row.sentByType === 'user'
            ? ('person' as const)
            : ('ami' as const),
      body: row.body,
      createdAt: row.createdAt.toISOString(),
      senderName:
        row.direction === 'outgoing' && row.sentByType === 'user' && row.sentByUserId !== null
          ? senderNames.get(row.sentByUserId)
          : undefined,
    })),
  };
}

/** The visitor left an email address (C-9's precondition). */
export async function attachVisitorEmail(
  db: AnyDb,
  input: { organizationId: string; conversationId: string; visitorToken: string; email: string },
): Promise<void> {
  const conversationRow = await mustGetVisitorConversation(
    db,
    input.organizationId,
    input.conversationId,
    input.visitorToken,
  );
  await setCustomerEmail(db, {
    organizationId: input.organizationId,
    customerId: conversationRow.customerId,
    email: input.email,
  });
}

/**
 * The connectors the chat fallback may send through (E-2). Both optional:
 * an omitted Gmail is built per workspace at call time; an omitted email
 * adapter is built from the environment.
 */
export interface VisitorFallbackConnectors {
  gmail?: GmailConnector;
  email?: EmailConnector;
}

/**
 * C-9's fallback: the visitor closed the page after leaving an address, and
 * a person's reply went unseen. The reply goes out from the workspace's own
 * support address (Q-10, E-2): through the workspace's Gmail connector when
 * one is connected — the same seam Ami's sends use, the rendered reply as
 * plain text — and through the email adapter (Resend) from the workspace's
 * real stored support address only when no Gmail exists. A made-up
 * `support@<slug>.example` is never used. With neither channel the
 * fallback refuses honestly: nothing is sent and no sent marker is
 * written, so a later call can try again.
 *
 * A-17: idempotent under a race, not just in sequence. Pagehide can fire
 * twice, and two calls that merely checked-then-recorded could both pass
 * the check and both send. The whole fallback now runs inside one
 * transaction holding the conversation row's lock: the second call waits
 * for the first to commit, then reads the sent marker and stands down.
 * The provider call sits inside the lock deliberately — a send that throws
 * rolls the claim back, so a failed send can be retried honestly.
 */
export async function emailFallbackIfClosed(
  db: AnyDb,
  connectors: VisitorFallbackConnectors = {},
  input: { organizationId: string; conversationId: string; visitorToken: string },
): Promise<{ sent: boolean }> {
  return db.transaction(async (tx) => {
    const locked = await tx
      .select()
      .from(conversation)
      .where(
        and(
          eq(conversation.organizationId, input.organizationId),
          eq(conversation.id, input.conversationId),
        ),
      )
      .for('update')
      .limit(1);
    const conversationRow = locked[0];
    if (!conversationRow || conversationRow.visitorToken !== input.visitorToken) {
      return { sent: false };
    }
    // The idempotency check reads an existence query, not the log's rows:
    // the log reads are paged now, and a check that only
    // saw the newest page could send the fallback email twice.
    const alreadySent = await hasLoggedDetail(
      tx,
      input.organizationId,
      input.conversationId,
      FALLBACK_SENT_DETAIL,
    );
    if (alreadySent) {
      return { sent: false };
    }
    const customerRow = await getCustomer(tx, input.organizationId, conversationRow.customerId);
    const address = realVisitorEmail(customerRow?.email ?? null);
    if (!address) {
      return { sent: false };
    }
    const rows = await listMessages(tx, input.organizationId, input.conversationId);
    const personReply = rows.findLast(
      (row) => row.direction === 'outgoing' && row.sentByType === 'user',
    );
    if (!personReply) {
      return { sent: false };
    }
    const [org, sender, visitorMessage] = await Promise.all([
      getOrganization(tx, input.organizationId),
      personReply.sentByUserId
        ? getMemberName(tx, input.organizationId, personReply.sentByUserId)
        : Promise.resolve({ name: 'The team', title: null, workspaceName: 'Pigeon' }),
      Promise.resolve(rows.findLast((row) => row.direction === 'incoming')),
    ]);
    if (!org) {
      return { sent: false };
    }
    const gmail = connectors.gmail ?? (await gmailConnectorForWorkspace(tx, input.organizationId));
    const rendered = await renderEmail(
      ChatReplyEmail({
        firstName: (customerRow?.name ?? 'there').split(' ')[0] ?? 'there',
        paragraphs: [personReply.body],
        signOff: sender.name.split(' ')[0] ?? 'The team',
        title: sender.title ?? '',
        note: `You left this address in the chat on ${org.name}'s help page, so the answer came here. Reply to this email to keep talking.`,
        subject: `Your chat with ${org.name}`,
        quoted: {
          who: customerRow?.name ?? 'You',
          when: visitorMessage
            ? visitorMessage.createdAt.toLocaleString('en-US', { timeZone: 'UTC' })
            : '',
          body: visitorMessage?.body ?? '',
        },
      }),
    );
    if (gmail) {
      // The workspace's own mailbox: the reply leaves it as plain text —
      // the same shape ami/send.ts sends drafts with.
      const result = await gmail.sendReply({
        to: address,
        subject: `Your chat with ${org.name}`,
        text: rendered.text,
      });
      if (!result.ok) {
        // Gmail refused: nothing is sent and no marker is written, so the
        // next pagehide (or a retry) can try again honestly.
        return { sent: false };
      }
    } else {
      // No Gmail: the email adapter (Resend) sends from the workspace's
      // real stored support address — never a made-up one. No address
      // stored, no channel: the honest refusal.
      const email = connectors.email ?? defaultEmailConnector();
      if (!email || !org.supportAddress) {
        return { sent: false };
      }
      await email.send({
        from: `${sender.name} at ${org.name} <${org.supportAddress}>`,
        to: address,
        subject: `Your chat with ${org.name}`,
        html: rendered.html,
        text: rendered.text,
      });
    }
    // The sent marker commits with the send inside the lock: the racing
    // second call cannot read the pre-marker state, so it never re-sends.
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: conversationRow.id,
      action: 'sent',
      actorType: 'ami',
      detail: FALLBACK_SENT_DETAIL,
    });
    return { sent: true };
  });
}

/** The replying person's name and title inside the workspace. */
async function getMemberName(
  db: AnyDb,
  organizationId: string,
  userId: string,
): Promise<{ name: string; title: string | null; workspaceName: string }> {
  const userRow = await getUserById(db, userId);
  if (!userRow) {
    return { name: 'The team', title: null, workspaceName: 'Pigeon' };
  }
  const memberRow = await getMemberByUser(db, organizationId, userId);
  return { name: userRow.name, title: memberRow?.jobTitle ?? null, workspaceName: 'Pigeon' };
}
