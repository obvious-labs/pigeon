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

import {
  addMessage,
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
  listActivity,
  listAllowedWidgetSites,
  listMessages,
  moveConversationState,
  recordActivity,
  setCustomerEmail,
  upsertVisitorCustomer,
} from '@/data-access/inbox';
import { listPigeonholes } from '@/data-access/setup';
import { getOrganization } from '@/data-access/workspace';
import { getOrCreateSubscription } from '@/data-access/billing';
import { recordConversationStarted } from '@/core/billing/service';
import { canAmiWork } from '@/core/billing/conversations';
import type { PlanId } from '@/integrations/billing/types';
import { listHouseRules } from '@/data-access/ami';
import type { AnyDb } from '@/data-access/types';
import { getEnv } from '@/env';
import { autoJoinFlock, clusterHunches } from '@/core/flocks/service';
import { normalizeSiteOrigin } from '@/core/connectors/copy';
import { ChatReplyEmail } from '@/emails/customer';
import { renderEmail } from '@/emails/render';
import { createAmiModel } from '@/integrations/ami';
import type { AmiModel } from '@/integrations/ami/types';
import { createEmailConnector } from '@/integrations/email';
import type { EmailConnector } from '@/integrations/email/types';
import { resolveAdapterMode } from '@/integrations/modes';
import type { amiDraft, conversation, pigeonhole } from '@/db/schema';

/** The hole a visitor chat lands in when the model's sort names no hole. */
const DEFAULT_HOLE_NAME_KEY = 'how-to';
/**
 * The hole a handed-off chat moves to (C-8), and the hole Ami's catch-up
 * pipeline never sorts or drafts in — a thread handed to a person is the
 * person's, whatever autonomy the workspace tuned it to (W-3, retest
 * defects 1 and 7). Exported for the answer pipeline's pre-sort gate.
 */
export const HANDOFF_HOLE_NAME_KEY = 'needs-a-human';
/** Marker email the visitor upsert starts from; a real address replaces it (C-9). */
const SYNTHETIC_EMAIL_DOMAIN = '@chat.pigeon.invalid';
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
  });
}

/** The email connector a route uses when no test supplies one. */
function defaultEmailConnector(): EmailConnector {
  return createEmailConnector(resolveAdapterMode(getEnv()));
}

/** Refusal copy for every unauthorized widget start (C-10). */
export const NOT_SET_UP_COPY = 'This chat is not set up';

/** Ami's holding line when the hole's leash is not Send (W-28). */
const HOLDING_LINE_COPY =
  'Hi, thanks for writing in. I’ve passed your message to the team, and a person will follow up.';

/** One chat message as the widget renders it, oldest first. */
interface VisitorChatMessage {
  id: string;
  /** visitor | ami | person — the bubble style follows it. */
  role: 'visitor' | 'ami' | 'person';
  body: string;
  createdAt: string;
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

function firstLine(text: string): string {
  const line = text.trim().split('\n')[0] ?? '';
  return line.length > 60 ? `${line.slice(0, 57)}...` : line;
}

/**
 * A visitor message sent from the widget: the first message sorts the chat
 * with Ami and files it in the sorted hole; the reply follows the hole's
 * leash (C-7 at Send, the holding line otherwise). At Fledgling's limit
 * (W-67) the chat still arrives — but lands unsorted and gets the holding
 * line instead of a draft, until the count starts again.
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
  const conversationRow =
    existing ?? (await startVisitorConversation(db, model, input, { paused }));

  await addMessage(db, {
    id: randomUUID(),
    conversationId: conversationRow.id,
    organizationId: input.organizationId,
    direction: 'incoming',
    channel: 'chat',
    body: input.text,
  });

  const hole = await getPigeonholeById(db, input.organizationId, conversationRow.pigeonholeId);
  if (!hole) {
    throw new Error(`conversation ${conversationRow.id} names a missing pigeonhole`);
  }
  // Flock seams (K-3, K-5): the visitor's message can auto-join an open
  // flock and joins Ami's hunch sample. A failure here never fails the
  // chat itself.
  try {
    await autoJoinFlock(db, {
      organizationId: input.organizationId,
      conversationId: conversationRow.id,
      messageText: input.text,
    });
  } catch (error) {
    console.error('flock auto-join failed.', error);
  }
  try {
    await clusterHunches(db, { organizationId: input.organizationId });
  } catch (error) {
    console.error('hunch clustering failed.', error);
  }
  // The leash (W-28) and the house rules (W-44) are read per message: Send
  // answers at once under the current rules, anything else holds with the
  // standing line.
  await replyWithinLeash(db, model, {
    organizationId: input.organizationId,
    conversationId: conversationRow.id,
    text: input.text,
    autonomy: hole.autonomy,
    paused,
    pigeonholeId: conversationRow.pigeonholeId,
  });

  return readVisitorChat(db, input.organizationId, conversationRow.id, input.visitorToken);
}

/** The first message: a visitor customer, Ami's sort — unless the meter
 *  pauses Ami (W-67), in which case the chat lands unsorted in the
 *  default hole — then the conversation row, counted on the meter. */
async function startVisitorConversation(
  db: AnyDb,
  ami: AmiModel,
  input: { organizationId: string; visitorToken: string; text: string },
  opts: { paused: boolean },
): Promise<typeof conversation.$inferSelect> {
  const customerRow = await upsertVisitorCustomer(db, input.organizationId, input.visitorToken);
  let sortConfidence: number | undefined;
  let holeId: string;
  if (opts.paused) {
    // W-67: no Ami work past the limit — the chat waits unsorted in the
    // default hole for the catch-up path when the count starts again.
    const fallback = await getPigeonholeByNameKey(db, input.organizationId, DEFAULT_HOLE_NAME_KEY);
    if (!fallback) {
      throw new Error(
        `no ${DEFAULT_HOLE_NAME_KEY} pigeonhole in workspace ${input.organizationId}`,
      );
    }
    holeId = fallback.id;
  } else {
    const outcome = await ami.sort({ conversationId: 'new-visitor-chat', text: input.text });
    const hole = await resolveSortedHole(db, input.organizationId, outcome.pigeonholeId);
    holeId = hole.id;
    sortConfidence = outcome.confidence;
  }
  const created = await createConversation(db, {
    id: randomUUID(),
    organizationId: input.organizationId,
    pigeonholeId: holeId,
    customerId: customerRow.id,
    subject: firstLine(input.text),
    status: 'needs_you',
    sortConfidence,
    visitorToken: input.visitorToken,
  });
  try {
    await recordConversationStarted(db, input.organizationId);
  } catch (error) {
    console.error('conversation counting failed.', error);
  }
  return created;
}

/** Ami's answer follows the hole's leash: Send answers at once (C-7) —
 *  but never past the meter's limit (W-67), where the holding line stands. */
async function replyWithinLeash(
  db: AnyDb,
  ami: AmiModel,
  input: {
    organizationId: string;
    conversationId: string;
    text: string;
    autonomy: string;
    paused?: boolean;
    pigeonholeId: string;
  },
): Promise<void> {
  // Once a person has replied, the thread is theirs (retest defect 3): no
  // Ami line rides on the visitor's follow-up, whatever the hole's autonomy
  // says — the leash must respect a person's reply, not only the handoff.
  const messages = await listMessages(db, input.organizationId, input.conversationId);
  if (messages.some((row) => row.direction === 'outgoing' && row.sentByType === 'user')) {
    return;
  }
  if (input.paused) {
    await addMessage(db, {
      id: randomUUID(),
      conversationId: input.conversationId,
      organizationId: input.organizationId,
      direction: 'outgoing',
      channel: 'chat',
      body: HOLDING_LINE_COPY,
      sentByType: 'ami',
    });
    return;
  }
  if (input.autonomy !== 'send') {
    // The holding line is a handoff promise (W-28), and a promise moves
    // the thread (W-3): a visitor-initiated handoff lands in Needs a
    // human so the Needs you pill counts it and the chip reads Needs you,
    // not 'Sent by Ami'. A promise is not a reason — no step-back reason
    // is recorded (W-34, PR #199: never invent). The paused branch above
    // stays put (W-67's catch-up design); the catch-up pipeline never
    // sorts or drafts inside the handoff hole, wherever the thread sits.
    const handoffHole = await getPigeonholeByNameKey(
      db,
      input.organizationId,
      HANDOFF_HOLE_NAME_KEY,
    );
    const moveTarget =
      handoffHole && handoffHole.id !== input.pigeonholeId ? handoffHole : undefined;
    // The message, the move, and their log lines commit together or not
    // at all.
    await db.transaction(async (tx) => {
      await addMessage(tx, {
        id: randomUUID(),
        conversationId: input.conversationId,
        organizationId: input.organizationId,
        direction: 'outgoing',
        channel: 'chat',
        body: HOLDING_LINE_COPY,
        sentByType: 'ami',
      });
      if (moveTarget) {
        await moveConversationState(tx, {
          organizationId: input.organizationId,
          conversationId: input.conversationId,
          pigeonholeId: moveTarget.id,
          status: 'needs_you',
          handoffReason: null,
        });
        await recordActivity(tx, {
          organizationId: input.organizationId,
          conversationId: input.conversationId,
          action: 'handed_off',
          actorType: 'ami',
          detail: `promised a person would follow up in the chat; moved to ${moveTarget.name}`,
        });
      }
    });
    return;
  }
  // W-44: the rules are read here, per message — a rule added a moment ago
  // binds this reply, with nothing cached between messages.
  const rules = await listHouseRules(db, input.organizationId);
  const outcome = await ami.draft({
    conversationId: input.conversationId,
    text: input.text,
    context: [],
    houseRules: rules.map((rule) => rule.text),
  });
  // The reply and its log line commit together or not at all.
  await db.transaction(async (tx) => {
    await addMessage(tx, {
      id: randomUUID(),
      conversationId: input.conversationId,
      organizationId: input.organizationId,
      direction: 'outgoing',
      channel: 'chat',
      body: outcome.text,
      sentByType: 'ami',
    });
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: input.conversationId,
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
  const hole = await getPigeonholeByNameKey(db, input.organizationId, HANDOFF_HOLE_NAME_KEY);
  if (!hole) {
    throw new Error(`no ${HANDOFF_HOLE_NAME_KEY} pigeonhole in workspace ${input.organizationId}`);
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
      // applies: record null and no reason chip renders (build-owner
      // decision on todo_iYQYLNRy).
      handoffReason: null,
    });
  }
  const owner = hole.ownerId ? await getUserById(db, hole.ownerId) : undefined;
  const personName = owner?.name.split(' ')[0] ?? undefined;
  // The handoff's message and its log line commit together or not at all.
  await db.transaction(async (tx) => {
    await addMessage(tx, {
      id: randomUUID(),
      conversationId: conversationRow.id,
      organizationId: input.organizationId,
      direction: 'outgoing',
      channel: 'chat',
      body: handoffChatLine(personName, input.conversationId !== undefined),
      sentByType: 'ami',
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
  const isHandedOff = hole?.nameKey === HANDOFF_HOLE_NAME_KEY;
  const owner = isHandedOff && hole?.ownerId ? await getUserById(db, hole.ownerId) : undefined;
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

/** The visitor's real address, or null while they gave none (C-9). */
function realEmail(email: string | null): string | null {
  if (!email || email.endsWith(SYNTHETIC_EMAIL_DOMAIN)) {
    return null;
  }
  return email;
}

/**
 * C-9's fallback: the visitor closed the page after leaving an address, and
 * a person's reply went unseen. The reply goes out as the ChatReplyEmail
 * from the person at the workspace, at the workspace's support address
 * (Q-10), with the visitor's own words quoted. Idempotent through the
 * activity log, because pagehide can fire twice.
 */
export async function emailFallbackIfClosed(
  db: AnyDb,
  email: EmailConnector = defaultEmailConnector(),
  input: { organizationId: string; conversationId: string; visitorToken: string },
): Promise<{ sent: boolean }> {
  const conversationRow = await getConversation(db, input.organizationId, input.conversationId);
  if (!conversationRow || conversationRow.visitorToken !== input.visitorToken) {
    return { sent: false };
  }
  const alreadySent = (await listActivity(db, input.organizationId, input.conversationId)).some(
    (entry) => entry.detail === FALLBACK_SENT_DETAIL,
  );
  if (alreadySent) {
    return { sent: false };
  }
  const customerRow = await getCustomer(db, input.organizationId, conversationRow.customerId);
  const address = realEmail(customerRow?.email ?? null);
  if (!address) {
    return { sent: false };
  }
  const rows = await listMessages(db, input.organizationId, input.conversationId);
  const personReply = rows.findLast(
    (row) => row.direction === 'outgoing' && row.sentByType === 'user',
  );
  if (!personReply) {
    return { sent: false };
  }
  const [org, sender, visitorMessage] = await Promise.all([
    getOrganization(db, input.organizationId),
    personReply.sentByUserId
      ? getMemberName(db, input.organizationId, personReply.sentByUserId)
      : Promise.resolve({ name: 'The team', title: null }),
    Promise.resolve(rows.findLast((row) => row.direction === 'incoming')),
  ]);
  if (!org) {
    return { sent: false };
  }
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
  await email.send({
    from: `${sender.name} at ${org.name} <support@${slug(org.name)}.example>`,
    to: address,
    subject: `Your chat with ${org.name}`,
    html: rendered.html,
    text: rendered.text,
  });
  // The log line rides its own write after the provider call (idempotency
  // comes from the FALLBACK_SENT_DETAIL check above — pagehide can fire
  // twice), so a retry never re-sends, and a crash between the two only
  // allows one honest retry.
  await recordActivity(db, {
    organizationId: input.organizationId,
    conversationId: conversationRow.id,
    action: 'sent',
    actorType: 'ami',
    detail: FALLBACK_SENT_DETAIL,
  });
  return { sent: true };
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

/** Lowercase letters only: the support address host from the workspace name. */
function slug(name: string): string {
  return name.toLowerCase().replace(/[^a-z]+/g, '') || 'workspace';
}
