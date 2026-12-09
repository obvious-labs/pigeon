/**
 * Inbound-email intake data access: the queries the email intake domain
 * calls. Same shape as the Slack intake module — every function takes
 * `organizationId` and filters on it. The one unscoped lookup is the
 * recipient address map: an email event names a support address, and the
 * workspace's own row is what says which workspace it belongs to.
 */
import { and, asc, eq, isNull, or } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';

import { conversation, customer, message, organization, pigeonhole } from '@/db/schema';
import type { AnyDb } from './types';

/**
 * The workspace whose support address received the mail (C-1). Lookup by
 * the exact address, lower-cased — mail servers treat the domain as
 * case-insensitive and the sender never controls capitalization. No row,
 * no fallback: an unmapped address lands nowhere. The LIMIT 1 is honest
 * because the lower-cased unique index on support_address (migration 0014)
 * lets at most one workspace hold an address.
 */
export async function getOrganizationBySupportAddress(
  db: AnyDb,
  address: string,
): Promise<typeof organization.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(organization)
    .where(eq(organization.supportAddress, address.trim().toLowerCase()))
    .limit(1);
  return rows[0];
}

/**
 * At-least-once delivery: the provider may deliver the same event twice
 * (and Resend retries a non-2xx or a timed-out delivery). A repeated
 * delivery is the same email — the same provider message id — so intake
 * is a no-op instead of a second message. Identity first: any row stored
 * with the message id makes the delivery a replay, whatever the body.
 * Rows stored before the identity column existed (external_message_id
 * null) keep the pre-identity rule — the same thread key and body
 * arriving on the gmail channel — so an old replay still dedupes.
 */
export async function findIncomingEmailMessage(
  db: AnyDb,
  organizationId: string,
  messageId: string,
  threadKey: string,
  body: string,
): Promise<typeof message.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(message)
    .where(
      and(
        eq(message.organizationId, organizationId),
        eq(message.channel, 'gmail'),
        eq(message.direction, 'incoming'),
        or(
          eq(message.externalMessageId, messageId),
          and(
            isNull(message.externalMessageId),
            eq(message.externalThreadId, threadKey),
            eq(message.body, body),
          ),
        ),
      ),
    )
    .limit(1);
  return rows[0];
}

/**
 * The stored message a lost insert race answers with: after the unique
 * intake-identity index refuses a second row for one message id, the
 * losing delivery re-selects the winner's row and answers a replay
 * instead of failing. Undefined when no row holds the id (the caller
 * rethrows the conflict).
 */
export async function findIncomingEmailMessageByIdentity(
  db: AnyDb,
  organizationId: string,
  messageId: string,
): Promise<typeof message.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(message)
    .where(
      and(
        eq(message.organizationId, organizationId),
        eq(message.channel, 'gmail'),
        eq(message.direction, 'incoming'),
        eq(message.externalMessageId, messageId),
      ),
    )
    .limit(1);
  return rows[0];
}

/**
 * The conversation a continuing email thread belongs to (C-3): the first
 * message stored with the same provider thread id, scoped to the
 * workspace the address resolved. Undefined when the email opens a new
 * conversation.
 */
export async function findConversationIdByEmailThread(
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
        eq(message.channel, 'gmail'),
        eq(message.externalThreadId, threadId),
      ),
    )
    .limit(1);
  return rows[0]?.conversationId;
}

/**
 * A customer by exact email within the workspace; the envelope sender's
 * display name is secondary. Email addresses are case-insensitive here
 * for the same reason the support address is.
 */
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

export async function createEmailCustomer(
  db: AnyDb,
  input: { organizationId: string; email: string; name: string },
): Promise<typeof customer.$inferSelect> {
  const rows = await db
    .insert(customer)
    .values({
      id: randomUUID(),
      organizationId: input.organizationId,
      name: input.name,
      email: input.email,
    })
    .returning();
  const inserted = rows[0];
  if (!inserted) {
    throw new Error('customer insert returned no row');
  }
  return inserted;
}

/**
 * A new conversation from email intake. It lands unsorted (sortConfidence
 * null, the W-33 waiting-to-catch-up state) in the workspace's first
 * pigeonhole; Ami sorts it on arrival (T4).
 */
export async function createEmailIntakeConversation(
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

/**
 * An email message on a conversation. `externalThreadId` carries the
 * provider thread id when the mail continues a thread (C-3) and the
 * provider message id on the first message, which is also the thread
 * key. `externalMessageId` always carries the provider message id — the
 * delivery identity the unique intake-identity index (migration 0017)
 * enforces, so a redelivery of the same email cannot store a second row.
 */
export async function createEmailIntakeMessage(
  db: AnyDb,
  input: {
    organizationId: string;
    conversationId: string;
    body: string;
    externalThreadId: string;
    externalMessageId: string;
    sentAt: Date;
  },
): Promise<typeof message.$inferSelect> {
  const rows = await db
    .insert(message)
    .values({
      id: randomUUID(),
      organizationId: input.organizationId,
      conversationId: input.conversationId,
      direction: 'incoming',
      channel: 'gmail',
      body: input.body,
      sentByType: null,
      externalThreadId: input.externalThreadId,
      externalMessageId: input.externalMessageId,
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
