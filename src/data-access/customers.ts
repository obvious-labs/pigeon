/**
 * Customer data access: the people behind the conversations — reads for
 * the conversation header and the customer panel, and the chat widget's
 * visitor upserts (W-16, C-6 to C-10). Split out of inbox.ts per the
 * audit's oversized-modules table; every function keeps its signature.
 * Every function takes `organizationId` and filters on it — scope by
 * construction, never by remembering (AGENTS.md, W-63).
 */
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';

import { conversation, customer, flock, flockMember, message, user } from '@/db/schema';
import type { AnyDb } from './types';
export async function getCustomer(
  db: AnyDb,
  organizationId: string,
  customerId: string,
): Promise<typeof customer.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(customer)
    .where(and(eq(customer.organizationId, organizationId), eq(customer.id, customerId)))
    .limit(1);
  return rows[0];
}

/** The assignee's name for the conversation header (W-16). */
export async function getUserById(
  db: AnyDb,
  userId: string,
): Promise<{ id: string; name: string } | undefined> {
  const rows = await db
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  return rows[0];
}

/** Every conversation the customer has with the workspace (W-16). */
export async function countCustomerConversations(
  db: AnyDb,
  organizationId: string,
  customerId: string,
): Promise<number> {
  const rows = await db
    .select({ id: conversation.id })
    .from(conversation)
    .where(
      and(eq(conversation.organizationId, organizationId), eq(conversation.customerId, customerId)),
    );
  return rows.length;
}

/**
 * The customer panel's "Earlier" rows (W-16, answer.html): the customer's
 * other conversations, newest first, at most the two the prototype draws,
 * each with the flock it joined (the panel links it) and who answered last.
 */
export interface CustomerEarlierConversation {
  id: string;
  subject: string;
  lastMessageAt: Date;
  /** The flock the conversation belongs to, with its size and start. */
  flock: { id: string; memberCount: number; startedAt: Date } | null;
  /** Who sent the last outgoing message: 'ami', 'user', or null (no reply yet). */
  answeredBy: 'ami' | 'user' | null;
  /** The answering person's name, when answeredBy is 'user'. */
  answeredByName: string | null;
  answeredAt: Date | null;
}

export async function listCustomerEarlierConversations(
  db: AnyDb,
  organizationId: string,
  customerId: string,
  excludeConversationId: string,
): Promise<CustomerEarlierConversation[]> {
  const rows = await db
    .select({
      id: conversation.id,
      subject: conversation.subject,
      lastMessageAt: conversation.lastMessageAt,
    })
    .from(conversation)
    .where(
      and(
        eq(conversation.organizationId, organizationId),
        eq(conversation.customerId, customerId),
        // The open conversation is the one being read, never an Earlier row.
        sql`${conversation.id} <> ${excludeConversationId}`,
      ),
    )
    .orderBy(desc(conversation.lastMessageAt))
    .limit(2);
  if (rows.length === 0) {
    return [];
  }
  const ids = rows.map((row) => row.id);

  // Flock memberships with each flock's size; the panel links "In a flock
  // of 9, Sep 30" (answer.html), the count of conversations and the
  // flock's own start date.
  const memberships = await db
    .select({
      conversationId: flockMember.conversationId,
      flockId: flock.id,
      startedAt: flock.createdAt,
    })
    .from(flockMember)
    .innerJoin(flock, eq(flockMember.flockId, flock.id))
    .where(
      and(eq(flockMember.organizationId, organizationId), inArray(flockMember.conversationId, ids)),
    );
  const flockIds = [...new Set(memberships.map((m) => m.flockId))];
  const counts = await db
    .select({ flockId: flockMember.flockId, total: sql<number>`count(*)` })
    .from(flockMember)
    .where(
      and(eq(flockMember.organizationId, organizationId), inArray(flockMember.flockId, flockIds)),
    )
    .groupBy(flockMember.flockId);
  const countOf = new Map(counts.map((c) => [c.flockId, Number(c.total)]));

  // The answering actor: the newest outgoing message per conversation,
  // read in one pass over each conversation's replies.
  const replies = await db
    .select({
      conversationId: message.conversationId,
      sentByType: message.sentByType,
      sentByUserId: message.sentByUserId,
      createdAt: message.createdAt,
    })
    .from(message)
    .where(
      and(
        eq(message.organizationId, organizationId),
        eq(message.direction, 'outgoing'),
        inArray(message.conversationId, ids),
      ),
    )
    .orderBy(message.createdAt);
  const lastReply = new Map<string, (typeof replies)[number]>();
  for (const reply of replies) {
    lastReply.set(reply.conversationId, reply);
  }
  const replierNames = new Map<string, string>();
  const replierIds = [...new Set([...lastReply.values()].map((r) => r.sentByUserId ?? ''))].filter(
    Boolean,
  );
  if (replierIds.length > 0) {
    const names = await db
      .select({ id: user.id, name: user.name })
      .from(user)
      .where(inArray(user.id, replierIds));
    for (const row of names) {
      replierNames.set(row.id, row.name);
    }
  }

  return rows.map((row) => {
    const membership = memberships.find((m) => m.conversationId === row.id);
    const reply = lastReply.get(row.id);
    return {
      id: row.id,
      subject: row.subject,
      lastMessageAt: row.lastMessageAt,
      flock: membership
        ? {
            id: membership.flockId,
            memberCount: countOf.get(membership.flockId) ?? 1,
            startedAt: membership.startedAt,
          }
        : null,
      answeredBy: reply ? (reply.sentByType === 'user' ? 'user' : 'ami') : null,
      answeredByName: reply?.sentByUserId ? (replierNames.get(reply.sentByUserId) ?? null) : null,
      answeredAt: reply?.createdAt ?? null,
    };
  });
}

/** The marker domain of the synthetic visitor email (C-6): not a real host. */
const CHAT_VISITOR_EMAIL_MARKER = '@chat.pigeon.invalid';

/** The synthetic email the visitor upsert starts from (C-6). */
export function chatVisitorEmail(visitorToken: string): string {
  return `chat-visitor-${visitorToken}${CHAT_VISITOR_EMAIL_MARKER}`;
}

/**
 * Whether the email is an anonymous chat visitor's marker rather than a
 * real address: such a customer is known only once they leave a real
 * email (attachVisitorEmail replaces the marker). A missing email is
 * treated the same way — nothing about the person is known.
 */
export function isAnonymousChatVisitorEmail(email: string | null | undefined): boolean {
  return email === null || email === undefined || email.endsWith(CHAT_VISITOR_EMAIL_MARKER);
}

export async function upsertVisitorCustomer(
  db: AnyDb,
  organizationId: string,
  visitorToken: string,
): Promise<typeof customer.$inferSelect> {
  // The synthetic email is the upsert key: unique per token, so the same
  // visitor always resolves to one customer row (Postgres does not treat
  // NULL emails as duplicates). attachVisitorEmail replaces it when the
  // visitor gives a real address.
  const syntheticEmail = chatVisitorEmail(visitorToken);
  const rows = await db
    .insert(customer)
    .values({
      id: randomUUID(),
      organizationId,
      name: `Chat visitor ${visitorToken.slice(0, 8)}`,
      email: syntheticEmail,
    })
    .onConflictDoNothing()
    .returning();
  const inserted = rows[0];
  if (inserted) {
    return inserted;
  }
  // A concurrent insert with the same (org, email) key raced us; read it.
  const existing = await getCustomerByEmail(db, organizationId, syntheticEmail);
  if (!existing) {
    throw new Error('visitor customer insert returned no row');
  }
  return existing;
}

/** The visitor's conversation by token, undefined when there is none yet. */
export async function getConversationByVisitorToken(
  db: AnyDb,
  organizationId: string,
  visitorToken: string,
): Promise<typeof conversation.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(conversation)
    .where(
      and(
        eq(conversation.organizationId, organizationId),
        eq(conversation.visitorToken, visitorToken),
      ),
    )
    .limit(1);
  return rows[0];
}

/** A customer by the placeholder email the visitor upsert built, or undefined. */
export async function getCustomerByEmail(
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

/** Replace the customer's email (the visitor leaving an address, C-9). */
export async function setCustomerEmail(
  db: AnyDb,
  input: { organizationId: string; customerId: string; email: string },
): Promise<typeof customer.$inferSelect | undefined> {
  const rows = await db
    .update(customer)
    .set({ email: input.email })
    .where(
      and(eq(customer.organizationId, input.organizationId), eq(customer.id, input.customerId)),
    )
    .returning();
  return rows[0];
}
