/**
 * Slack intake (C-11): a customer writes in a shared Slack channel, the
 * message becomes a conversation for their company, and replies route back
 * into the same Slack thread. The channel-to-workspace map is the
 * `slack_channel` table; conversation and message rows go through the
 * data-access layer; delivery goes through the Slack connector (decision
 * 0008), which the send path (T4) hands in and which tests run as the
 * scripted double from PR #5.
 */
import { z } from 'zod';

import { getConversation, getConnectorByKind, getCustomer } from '@/data-access/inbox';
import type { AnyDb } from '@/data-access/types';
import { isUniqueViolation } from './email-intake';
import { recordConversationStarted } from '@/core/billing/service';
import { mapJoinedSlackChannel } from '@/core/connectors/connect';
import {
  createCustomer,
  createIntakeConversation,
  createIntakeMessage,
  findConversationIdBySlackThread,
  findCustomerByEmail,
  findCustomerByName,
  findIncomingSlackEvent,
  findIncomingSlackMessage,
  findSlackThreadForConversation,
  getSlackChannel,
  healCustomerIdentity,
  mergeCustomer,
  touchConversation,
} from '@/data-access/slack-intake';
import type { ChannelMessage, SlackConnector } from '@/integrations/slack/types';
import type { AmiModel } from '@/integrations/ami/types';
import { answerOnArrival } from '@/core/ami/arrival';
import { enforceIntakeHandoff } from './intake-handoff';

/** The subject a new conversation carries: the opening words of the request. */
export function subjectFromMessage(text: string): string {
  const firstLine = text.trim().split('\n', 1)[0] ?? text.trim();
  const flat = firstLine.replace(/\s+/g, ' ');
  return flat.length > 80 ? `${flat.slice(0, 77)}...` : flat;
}

/**
 * Slack timestamps are epoch seconds ("1728732000.000100"); the scripted
 * double and the emulated seam speak ISO. Accept both.
 */
export function parseSentAt(raw: string): Date {
  if (/^\d+(\.\d+)?$/.test(raw.trim())) {
    return new Date(Number(raw.trim()) * 1000);
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`unreadable Slack timestamp: ${raw}`);
  }
  return parsed;
}

/**
 * Slack's Events API payload. `url_verification` is the handshake Slack
 * sends when a request URL is first confirmed; `event_callback` carries
 * the messages. `authorName` is the emulated seam: the scripted double
 * speaks display names, while real Slack events carry a user id plus a
 * `user_profile`, whose display fields are what a conversation header
 * should show.
 */
const slackEventPayload = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('url_verification'),
    challenge: z.string().min(1),
  }),
  z.object({
    type: z.literal('event_callback'),
    /** The envelope's delivery id: the intake idempotency key (OD10-04). */
    event_id: z.string().min(1).optional(),
    event: z.discriminatedUnion('type', [
      z.object({
        type: z.literal('message'),
        channel: z.string().min(1),
        text: z.string().min(1),
        ts: z.string().min(1),
        thread_ts: z.string().optional(),
        subtype: z.string().optional(),
        // A-7: messages from apps (Ami's own replies among them) carry
        // bot_id and no subtype — the schema must see the field to filter it.
        bot_id: z.string().optional(),
        user: z.string().optional(),
        authorName: z.string().optional(),
        user_profile: z
          .object({
            real_name: z.string().optional(),
            display_name: z.string().optional(),
            name: z.string().optional(),
            email: z.string().optional(),
          })
          .optional(),
      }),
      // Sa6qoabJ: the bot joining a channel after the connect — the second
      // way the channel map fills. (member_left_channel needs nothing: the
      // map is routing configuration, kept on purpose.)
      z.object({
        type: z.literal('member_joined_channel'),
        channel: z.string().min(1),
        channel_type: z.string().optional(),
        user: z.string().optional(),
      }),
    ]),
  }),
]);

/** What the events route answers with, per Slack's contract. */
export type SlackEventOutcome =
  | { action: 'challenge'; challenge: string }
  | { action: 'ignored'; reason: string }
  | { action: 'received'; organizationId: string; conversationId: string; created: boolean };

/**
 * True when a stored customer name is a bare Slack user id — what intake
 * stored before profile names were persisted (and what an event without
 * a profile still offers). Slack's own ids are `U` + digits and capitals;
 * the C-11 probe's `U-nellabara` has the dash form, so both count.
 */
export function isRawSlackUserId(name: string): boolean {
  if (!/^U[A-Za-z0-9-]{5,}$/.test(name)) {
    return false;
  }
  return /[0-9-]/.test(name.slice(1));
}

/**
 * The customer-facing name an event's author should carry, in preference
 * order: the scripted double's `authorName`, then the real event's
 * profile fields, then the raw user id. Empty and blank values are
 * skipped — a profile field that is set but blank is not a name.
 */
export function slackAuthorName(event: {
  user?: string;
  authorName?: string;
  user_profile?: { real_name?: string; display_name?: string; name?: string };
}): string {
  const candidates = [
    event.authorName,
    event.user_profile?.real_name,
    event.user_profile?.display_name,
    event.user_profile?.name,
    event.user,
  ];
  for (const candidate of candidates) {
    const trimmed = candidate?.trim();
    if (trimmed) {
      return trimmed;
    }
  }
  return 'Unknown author';
}

/**
 * The customer a message belongs to: a known profile email first, then
 * the display name, then a row an earlier intake stored under the raw
 * user id; otherwise a new customer under the best name the event has.
 */
async function resolveCustomerId(
  db: AnyDb,
  organizationId: string,
  event: ChannelMessage,
  company: string | null,
): Promise<string> {
  const authorEmail = event.authorEmail?.trim();
  const known = authorEmail
    ? await findCustomerByEmail(db, organizationId, authorEmail)
    : undefined;
  const existing =
    known ??
    (await findCustomerByName(db, organizationId, event.author)) ??
    (event.authorId && event.authorId !== event.author
      ? await findCustomerByName(db, organizationId, event.authorId)
      : undefined);
  if (existing) {
    await healStoredCustomer(db, organizationId, existing.id, event);
    return existing.id;
  }
  return (
    await createCustomer(db, {
      organizationId,
      name: event.author,
      email: authorEmail,
      company,
    })
  ).id;
}

/**
 * Heals a stored customer when an event now carries what intake once
 * missed: a real name for a row stored under a raw user id, or an email
 * for a row stored without one. Nothing else changes.
 *
 * When the event's email already belongs to another row of the workspace
 * (pre-fix residue: the resolved identity was created on a fresh thread
 * while this legacy row kept the history), the two rows are one person:
 * the legacy row merges into the identity that owns the email. And a heal
 * is a repair, never a gate — any failure degrades to the pre-fix display
 * (raw user id) with a logged warning instead of failing intake.
 */
async function healStoredCustomer(
  db: AnyDb,
  organizationId: string,
  customerId: string,
  event: ChannelMessage,
): Promise<void> {
  const customerRow = await getCustomer(db, organizationId, customerId);
  if (!customerRow) {
    return;
  }
  const authorEmail = event.authorEmail?.trim();
  const betterName =
    event.author !== customerRow.name && isRawSlackUserId(customerRow.name)
      ? event.author
      : undefined;
  const missingEmail = authorEmail && !customerRow.email ? authorEmail : undefined;
  if (!betterName && !missingEmail) {
    return;
  }
  try {
    if (missingEmail) {
      const owner = await findCustomerByEmail(db, organizationId, missingEmail);
      if (owner && owner.id !== customerId) {
        await mergeCustomer(db, organizationId, customerId, owner.id);
        // The survivor may itself be a raw-id row that an email-only
        // event created earlier; give it the event's real name too.
        if (betterName && isRawSlackUserId(owner.name)) {
          await healCustomerIdentity(db, organizationId, owner.id, { name: betterName });
        }
        return;
      }
    }
    await healCustomerIdentity(db, organizationId, customerId, {
      name: betterName,
      email: missingEmail,
    });
  } catch (error) {
    console.error(
      `customer identity heal failed for customer ${customerId}; keeping the stored identity.`,
      error,
    );
  }
}

export type SlackIntakeResult =
  | { ok: true; organizationId: string; conversationId: string; created: boolean }
  | {
      ok: false;
      reason: 'unknown_channel' | 'connector_not_connected' | 'already_received';
    };

/**
 * One inbound Slack message becomes (or joins) a conversation. Idempotent:
 * Slack delivers events at least once, and the second delivery finds the
 * message already stored and changes nothing.
 */
export async function intakeSlackMessage(
  db: AnyDb,
  event: ChannelMessage,
  ami?: AmiModel,
): Promise<SlackIntakeResult> {
  const channel = await getSlackChannel(db, event.channelId);
  if (!channel) {
    return { ok: false, reason: 'unknown_channel' };
  }
  const organizationId = channel.organizationId;

  // The channel map survives a disconnect (it is routing configuration),
  // so the connector's own state is what says whether messages land:
  // a disconnected workspace's events refuse until it connects again,
  // the same gate email intake applies (W-51).
  const slack = await getConnectorByKind(db, organizationId, 'slack');
  if (!slack || slack.state !== 'connected') {
    return { ok: false, reason: 'connector_not_connected' };
  }

  // Idempotency (OD10-04): a delivery that carries its envelope event_id
  // dedupes on it — the message_intake_identity_idx unique index makes the
  // storage refuse a second row for one event. The emulated seam and
  // pre-event-id rows carry none and dedupe on thread + text, as before.
  const received = event.eventId
    ? await findIncomingSlackEvent(db, organizationId, event.eventId)
    : await findIncomingSlackMessage(db, organizationId, event.threadId, event.text);
  if (received) {
    return { ok: true, organizationId, conversationId: received.conversationId, created: false };
  }

  const sentAt = parseSentAt(event.sentAt);

  // The customer resolution, conversation, message row and thread touch
  // land in one db.transaction (OD10-04): a failure leaves no half-filed
  // conversation, and a re-delivery that loses the unique-index race (two
  // deliveries of one event in flight) rolls back whole and answers a
  // replay. The meter count and Ami's arrival work follow the commit — a
  // counting failure is never an intake failure, and a model fault never
  // holds a transaction open.
  let conversationId: string;
  let created: boolean;
  try {
    ({ conversationId, created } = await db.transaction(async (tx) => {
      const existingConversationId = await findConversationIdBySlackThread(
        tx,
        organizationId,
        event.threadId,
      );
      const created = !existingConversationId;
      let conversationId = existingConversationId;
      if (!conversationId) {
        const customerId = await resolveCustomerId(tx, organizationId, event, channel.company);
        conversationId = (
          await createIntakeConversation(tx, {
            organizationId,
            customerId,
            subject: subjectFromMessage(event.text),
            receivedAt: sentAt,
          })
        ).id;
      } else {
        // The conversation already existed: the person may have first
        // written before intake stored profile names. A profile on this
        // event heals the row instead of leaving the bare user id on the
        // screen.
        const conversationRow = await getConversation(tx, organizationId, conversationId);
        if (conversationRow) {
          await healStoredCustomer(tx, organizationId, conversationRow.customerId, event);
        }
      }
      await createIntakeMessage(tx, {
        organizationId,
        conversationId,
        direction: 'incoming',
        body: event.text,
        externalThreadId: event.threadId,
        externalChannelId: event.channelId,
        externalMessageId: event.eventId ?? null,
        sentAt,
      });
      if (!created) {
        await touchConversation(tx, organizationId, conversationId, sentAt);
      }
      return { conversationId, created };
    }));
  } catch (error) {
    if (event.eventId && isUniqueViolation(error)) {
      // A parallel delivery of the same event won the insert (the unique
      // intake-identity index refused the second row): answer the winner
      // instead of failing the delivery.
      const winner = await findIncomingSlackEvent(db, organizationId, event.eventId);
      if (winner) {
        return {
          ok: true,
          organizationId,
          conversationId: winner.conversationId,
          created: false,
        };
      }
    }
    throw error;
  }
  // W-29/A-3: prices, contracts and legal matters go to a person — the
  // deterministic guard moves the conversation to Needs a human with a
  // handoff reason before Ami is ever asked, whatever the model would do.
  const handoff = await enforceIntakeHandoff(db, {
    organizationId,
    conversationId,
    subject: subjectFromMessage(event.text),
    latestIncomingBody: event.text,
  });
  if (created) {
    // W-67: the meter counts every new conversation while Fledgling. A
    // counting failure is visible, never an intake failure.
    try {
      await recordConversationStarted(db, organizationId);
    } catch (error) {
      console.error('conversation counting failed.', error);
    }
  }
  if (!created) {
    // A follow-up (A-5) must not re-run the pipeline over a conversation a
    // person may have moved, replied to or taken over: the thread's words
    // arrived, and Ami's earlier work on the conversation stands.
    return { ok: true, organizationId, conversationId, created };
  }
  // Ami works on the arrival (W-44, W-45, W-46): sort by the holes'
  // current descriptions, honor the current autonomy, follow the current
  // house rules — all read now, not at enqueue time. A model fault never
  // fails the intake; the message stays filed for the catch-up cron.
  // A handed-off conversation (A-3) skips the pipeline: answerConversation
  // refuses handoffReason rows, so the call would be a no-op anyway —
  // skipping it keeps the model cost off a conversation a person owns.
  if (!handoff.handedOff) {
    await answerOnArrival(db, { organizationId, conversationId }, ami);
  }
  return { ok: true, organizationId, conversationId, created };
}

/**
 * The events edge in one core call: verify the payload, answer the
 * handshake, intake a message, or map a joined channel. Later messages in
 * a known thread join the same conversation (C-3); edits and other
 * subtypes are ignored — Pigeon reads the thread's words, not its
 * revision history. A member_joined_channel fills the map (Sa6qoabJ);
 * nothing is filed for it.
 */
export async function intakeSlackEvent(db: AnyDb, payload: unknown): Promise<SlackEventOutcome> {
  const parsed = slackEventPayload.safeParse(payload);
  if (!parsed.success) {
    return { action: 'ignored', reason: 'unrecognized_payload' };
  }
  if (parsed.data.type === 'url_verification') {
    return { action: 'challenge', challenge: parsed.data.challenge };
  }
  const event = parsed.data.event;
  if (event.type === 'member_joined_channel') {
    const mapped = await mapJoinedSlackChannel(db, { channelId: event.channel });
    return { action: 'ignored', reason: `join_${mapped.action}` };
  }
  if (event.subtype) {
    return { action: 'ignored', reason: `subtype_${event.subtype}` };
  }
  if (event.bot_id) {
    // A-7: an app's message — Ami's own reply among them — is not a
    // customer writing in. Without this, Ami's Slack replies came back as
    // incoming customer messages and the thread fed on itself.
    return { action: 'ignored', reason: `bot_message_${event.bot_id}` };
  }
  const result = await intakeSlackMessage(db, {
    channelId: event.channel,
    threadId: event.thread_ts ?? event.ts,
    eventId: parsed.data.event_id,
    author: slackAuthorName(event),
    authorId: event.user,
    authorEmail: event.user_profile?.email?.trim() || undefined,
    text: event.text,
    sentAt: event.ts,
  });
  if (!result.ok) {
    return { action: 'ignored', reason: result.reason };
  }
  return {
    action: 'received',
    organizationId: result.organizationId,
    conversationId: result.conversationId,
    created: result.created,
  };
}

export type SlackReplyRoutingResult =
  | { ok: true; postedAt: string }
  | { ok: false; reason: 'not_found' | 'not_a_slack_conversation' | 'connector_refused' };

/**
 * Thread-reply routing: the answer to a Slack conversation goes back into
 * the same Slack thread. The send path (T4) calls this after approval,
 * handing in the connector for the environment; tests hand in the
 * scripted double. Fails closed for anything that did not arrive through
 * Slack.
 */
export async function postReplyToSlackThread(
  db: AnyDb,
  connector: SlackConnector,
  input: { organizationId: string; conversationId: string; text: string; sentAt?: Date },
): Promise<SlackReplyRoutingResult> {
  const target = await getConversation(db, input.organizationId, input.conversationId);
  if (!target) {
    return { ok: false, reason: 'not_found' };
  }
  const route = await findSlackThreadForConversation(
    db,
    input.organizationId,
    input.conversationId,
  );
  if (!route) {
    return { ok: false, reason: 'not_a_slack_conversation' };
  }
  const sent = await connector.postReply({
    channelId: route.channelId,
    threadId: route.threadId,
    text: input.text,
  });
  if (!sent.ok) {
    return { ok: false, reason: 'connector_refused' };
  }
  await createIntakeMessage(db, {
    organizationId: input.organizationId,
    conversationId: input.conversationId,
    direction: 'outgoing',
    body: input.text,
    externalThreadId: route.threadId,
    externalChannelId: route.channelId,
    sentByType: 'ami',
    sentAt: input.sentAt ?? new Date(),
  });
  return { ok: true, postedAt: sent.postedAt };
}
