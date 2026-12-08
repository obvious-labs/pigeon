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

import { getConversation } from '@/data-access/inbox';
import type { AnyDb } from '@/data-access/types';
import {
  createCustomer,
  createIntakeConversation,
  createIntakeMessage,
  findConversationIdBySlackThread,
  findCustomerByName,
  findIncomingSlackMessage,
  findSlackThreadIdForConversation,
  getSlackChannel,
  touchConversation,
} from '@/data-access/slack-intake';
import type { ChannelMessage, SlackConnector } from '@/integrations/slack/types';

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
 * speaks display names, while real Slack events carry a user id until the
 * connection package adds the profile lookup.
 */
const slackEventPayload = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('url_verification'),
    challenge: z.string().min(1),
  }),
  z.object({
    type: z.literal('event_callback'),
    event: z.object({
      type: z.literal('message'),
      channel: z.string().min(1),
      text: z.string().min(1),
      ts: z.string().min(1),
      thread_ts: z.string().optional(),
      subtype: z.string().optional(),
      user: z.string().optional(),
      authorName: z.string().optional(),
    }),
  }),
]);

/** What the events route answers with, per Slack's contract. */
export type SlackEventOutcome =
  | { action: 'challenge'; challenge: string }
  | { action: 'ignored'; reason: string }
  | { action: 'received'; organizationId: string; conversationId: string; created: boolean };

export type SlackIntakeResult =
  | { ok: true; organizationId: string; conversationId: string; created: boolean }
  | { ok: false; reason: 'unknown_channel' | 'already_received' };

/**
 * One inbound Slack message becomes (or joins) a conversation. Idempotent:
 * Slack delivers events at least once, and the second delivery finds the
 * message already stored and changes nothing.
 */
export async function intakeSlackMessage(
  db: AnyDb,
  event: ChannelMessage,
): Promise<SlackIntakeResult> {
  const channel = await getSlackChannel(db, event.channelId);
  if (!channel) {
    return { ok: false, reason: 'unknown_channel' };
  }
  const organizationId = channel.organizationId;

  const received = await findIncomingSlackMessage(db, organizationId, event.threadId, event.text);
  if (received) {
    return { ok: true, organizationId, conversationId: received.conversationId, created: false };
  }

  const sentAt = parseSentAt(event.sentAt);
  const existingConversationId = await findConversationIdBySlackThread(
    db,
    organizationId,
    event.threadId,
  );

  let conversationId = existingConversationId;
  const created = !existingConversationId;
  if (!conversationId) {
    let customerId = (await findCustomerByName(db, organizationId, event.author))?.id;
    customerId ??= (
      await createCustomer(db, {
        organizationId,
        name: event.author,
        company: channel.company,
      })
    ).id;
    conversationId = (
      await createIntakeConversation(db, {
        organizationId,
        customerId,
        subject: subjectFromMessage(event.text),
        receivedAt: sentAt,
      })
    ).id;
  }

  await createIntakeMessage(db, {
    organizationId,
    conversationId,
    direction: 'incoming',
    body: event.text,
    externalThreadId: event.threadId,
    sentAt,
  });
  if (!created) {
    await touchConversation(db, organizationId, conversationId, sentAt);
  }
  return { ok: true, organizationId, conversationId, created };
}

/**
 * The events edge in one core call: verify the payload, answer the
 * handshake, or intake a message. Later messages in a known thread join
 * the same conversation (C-3); edits, joins and other subtypes are
 * ignored — Pigeon reads the thread's words, not its revision history.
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
  if (event.subtype) {
    return { action: 'ignored', reason: `subtype_${event.subtype}` };
  }
  const result = await intakeSlackMessage(db, {
    channelId: event.channel,
    threadId: event.thread_ts ?? event.ts,
    author: event.authorName ?? event.user ?? 'Unknown author',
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
  const threadId = await findSlackThreadIdForConversation(
    db,
    input.organizationId,
    input.conversationId,
  );
  if (!threadId) {
    return { ok: false, reason: 'not_a_slack_conversation' };
  }
  const sent = await connector.postReply(threadId, input.text);
  if (!sent.ok) {
    return { ok: false, reason: 'connector_refused' };
  }
  await createIntakeMessage(db, {
    organizationId: input.organizationId,
    conversationId: input.conversationId,
    direction: 'outgoing',
    body: input.text,
    externalThreadId: threadId,
    sentByType: 'ami',
    sentAt: input.sentAt ?? new Date(),
  });
  return { ok: true, postedAt: sent.postedAt };
}
