/**
 * Slack intake data access: the queries the Slack intake domain calls.
 * Every function takes `organizationId` and filters on it — scope by
 * construction, never by remembering. The one unscoped lookup is the
 * channel map itself: a Slack event names a channel, and the channel's
 * row is what says which workspace it belongs to.
 */
import { and, asc, eq, isNotNull } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';

import { conversation, customer, message, pigeonhole, slackChannel } from '@/db/schema';
import type { AnyDb } from './types';

/** The shared channel a Slack event arrived in, with its workspace. */
export async function getSlackChannel(
  db: AnyDb,
  channelId: string,
): Promise<typeof slackChannel.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(slackChannel)
    .where(eq(slackChannel.channelId, channelId))
    .limit(1);
  return rows[0];
}

/**
 * The conversation an inbound thread belongs to: the first message Pigeon
 * stored with that external thread id, scoped to the workspace the channel
 * map resolved. Replies join the same conversation (C-3).
 */
export async function findConversationIdBySlackThread(
  db: AnyDb,
  organizationId: string,
  threadId: string,
): Promise<string | undefined> {
  const rows = await db
    .select({ conversationId: message.conversationId })
    .from(message)
    .where(
      and(
        eq(message.organizationId, organizationId),
        eq(message.channel, 'slack'),
        eq(message.externalThreadId, threadId),
      ),
    )
    .limit(1);
  return rows[0]?.conversationId;
}

/**
 * At-least-once delivery: Slack may deliver the same event twice. A
 * delivery that carries its envelope event_id dedupes on it — the unique
 * message_intake_identity_idx index makes the storage itself refuse a
 * second row for one event (OD10-04), so a replay or a racing re-delivery
 * is the same message, not a heuristic match.
 */
export async function findIncomingSlackEvent(
  db: AnyDb,
  organizationId: string,
  eventId: string,
): Promise<typeof message.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(message)
    .where(
      and(
        eq(message.organizationId, organizationId),
        eq(message.channel, 'slack'),
        eq(message.direction, 'incoming'),
        eq(message.externalMessageId, eventId),
      ),
    )
    .limit(1);
  return rows[0];
}

/**
 * The emulated seam and events stored before the event id existed carry
 * none: a repeated event is the same author, thread and text, so intake is
 * a no-op instead of a second message.
 */
export async function findIncomingSlackMessage(
  db: AnyDb,
  organizationId: string,
  threadId: string,
  text: string,
): Promise<typeof message.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(message)
    .where(
      and(
        eq(message.organizationId, organizationId),
        eq(message.channel, 'slack'),
        eq(message.direction, 'incoming'),
        eq(message.externalThreadId, threadId),
        eq(message.body, text),
      ),
    )
    .limit(1);
  return rows[0];
}

/**
 * A customer by exact name within the workspace; Slack authors have no email.
 */
export async function findCustomerByName(
  db: AnyDb,
  organizationId: string,
  name: string,
): Promise<typeof customer.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(customer)
    .where(and(eq(customer.organizationId, organizationId), eq(customer.name, name)))
    .limit(1);
  return rows[0];
}

/** A customer by email within the workspace (a profile email may name a known customer). */
export async function findCustomerByEmail(
  db: AnyDb,
  organizationId: string,
  email: string,
): Promise<typeof customer.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(customer)
    .where(and(eq(customer.organizationId, organizationId), eq(customer.email, email)))
    .limit(1);
  return rows[0];
}

/**
 * Heals an existing customer's identity when a later event carries what
 * intake once missed: a display name for a row stored under a raw user
 * id, or an email for a row stored without one. Nothing else changes.
 */
export async function healCustomerIdentity(
  db: AnyDb,
  organizationId: string,
  customerId: string,
  identity: { name?: string; email?: string },
): Promise<void> {
  const updates: { name?: string; email?: string } = {};
  if (identity.name) {
    updates.name = identity.name;
  }
  if (identity.email) {
    updates.email = identity.email;
  }
  if (Object.keys(updates).length === 0) {
    return;
  }
  await db
    .update(customer)
    .set(updates)
    .where(and(eq(customer.organizationId, organizationId), eq(customer.id, customerId)));
}

/**
 * Two customer rows that are one person (pre-fix residue): the legacy
 * row's conversations move to the surviving row and the legacy row is
 * removed. Message history rides its conversation, so it is preserved;
 * the shared-channel map holds no customer reference and needs no change.
 */
export async function mergeCustomer(
  db: AnyDb,
  organizationId: string,
  sourceId: string,
  targetId: string,
): Promise<void> {
  await db
    .update(conversation)
    .set({ customerId: targetId })
    .where(
      and(eq(conversation.organizationId, organizationId), eq(conversation.customerId, sourceId)),
    );
  await db
    .delete(customer)
    .where(and(eq(customer.organizationId, organizationId), eq(customer.id, sourceId)));
}

export async function createCustomer(
  db: AnyDb,
  input: { organizationId: string; name: string; email?: string; company?: string | null },
): Promise<typeof customer.$inferSelect> {
  const rows = await db
    .insert(customer)
    .values({
      id: randomUUID(),
      organizationId: input.organizationId,
      name: input.name,
      email: input.email ?? null,
      company: input.company ?? null,
    })
    .returning();
  const inserted = rows[0];
  if (!inserted) {
    throw new Error('customer insert returned no row');
  }
  return inserted;
}

/**
 * A new conversation from intake. It lands unsorted (sortConfidence null,
 * the W-33 waiting-to-catch-up state) in the workspace's first pigeonhole;
 * Ami sorts it on arrival (T4).
 */
export async function createIntakeConversation(
  db: AnyDb,
  input: {
    organizationId: string;
    customerId: string;
    subject: string;
    receivedAt: Date;
  },
): Promise<typeof conversation.$inferSelect> {
  const holes = await db
    .select({ id: pigeonhole.id })
    .from(pigeonhole)
    .where(eq(pigeonhole.organizationId, input.organizationId))
    .orderBy(asc(pigeonhole.sortOrder))
    .limit(1);
  const firstHole = holes[0];
  if (!firstHole) {
    throw new Error('workspace has no pigeonhole to receive a conversation');
  }
  const rows = await db
    .insert(conversation)
    .values({
      id: randomUUID(),
      organizationId: input.organizationId,
      pigeonholeId: firstHole.id,
      customerId: input.customerId,
      subject: input.subject,
      status: 'needs_you',
      lastMessageAt: input.receivedAt,
      createdAt: input.receivedAt,
    })
    .returning();
  const inserted = rows[0];
  if (!inserted) {
    throw new Error('conversation insert returned no row');
  }
  return inserted;
}

export async function createIntakeMessage(
  db: AnyDb,
  input: {
    organizationId: string;
    conversationId: string;
    direction: 'incoming' | 'outgoing';
    body: string;
    externalThreadId: string;
    externalChannelId?: string | null;
    /** The envelope event_id (OD10-04): the intake-identity unique index's key. */
    externalMessageId?: string | null;
    sentByType?: 'ami' | 'user' | null;
    sentAt: Date;
  },
): Promise<typeof message.$inferSelect> {
  const rows = await db
    .insert(message)
    .values({
      id: randomUUID(),
      organizationId: input.organizationId,
      conversationId: input.conversationId,
      direction: input.direction,
      channel: 'slack',
      body: input.body,
      sentByType: input.sentByType ?? null,
      externalThreadId: input.externalThreadId,
      externalChannelId: input.externalChannelId ?? null,
      externalMessageId: input.externalMessageId ?? null,
      createdAt: input.sentAt,
    })
    .returning();
  const inserted = rows[0];
  if (!inserted) {
    throw new Error('message insert returned no row');
  }
  return inserted;
}

/** A later message in an existing thread keeps the conversation at the top. */
export async function touchConversation(
  db: AnyDb,
  organizationId: string,
  conversationId: string,
  lastMessageAt: Date,
): Promise<void> {
  await db
    .update(conversation)
    .set({ lastMessageAt })
    .where(
      and(eq(conversation.organizationId, organizationId), eq(conversation.id, conversationId)),
    );
}

/**
 * The Slack thread and channel a conversation replies into: the external
 * thread id and channel id of any Slack message on it. Undefined when the
 * conversation did not arrive through Slack, so a reply cannot be routed.
 * Both ids go together: Slack's chat.postMessage takes channel plus
 * thread_ts, and a ts alone cannot be resolved back to a channel.
 */
export async function findSlackThreadForConversation(
  db: AnyDb,
  organizationId: string,
  conversationId: string,
): Promise<{ threadId: string; channelId: string | null } | undefined> {
  const rows = await db
    .select({
      threadId: message.externalThreadId,
      channelId: message.externalChannelId,
    })
    .from(message)
    .where(
      and(
        eq(message.organizationId, organizationId),
        eq(message.conversationId, conversationId),
        eq(message.channel, 'slack'),
        isNotNull(message.externalThreadId),
      ),
    )
    .limit(1);
  const row = rows[0];
  if (!row?.threadId) {
    return undefined;
  }
  return { threadId: row.threadId, channelId: row.channelId ?? null };
}
