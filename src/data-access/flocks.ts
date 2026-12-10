/**
 * Flocks data access (track 11): the queries the flocks core calls. Every
 * function takes `organizationId` and filters on it — scope by
 * construction, never by remembering (AGENTS.md, W-63).
 */
import { and, desc, eq, gte, inArray, isNull, ne, sql } from 'drizzle-orm';
import type { IssueStatus } from '@/core/shared/enums';
import { randomUUID } from 'node:crypto';

import {
  conversation,
  customer,
  flock,
  flockHunch,
  flockIssue,
  flockMember,
  flockReturnFlight,
  flockReturnFlightEvent,
  flockReturnFlightNote,
  flockUpdate,
  message,
  pigeonhole,
  user,
} from '@/db/schema';
import type { AnyDb } from './types';

/** One flock with its member count, as the ranked list draws it (K-1). */
export interface FlockListRow {
  flock: typeof flock.$inferSelect;
  memberCount: number;
  issue: typeof flockIssue.$inferSelect | null;
  returnFlight: typeof flockReturnFlight.$inferSelect | null;
}

/** Flocks in the air, for the sidebar's Flocks count (W-12, W-63). */
export async function countFlocksInAir(db: AnyDb, organizationId: string): Promise<number> {
  const rows = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(flock)
    .where(and(eq(flock.organizationId, organizationId), eq(flock.status, 'in_the_air')));
  return rows[0]?.n ?? 0;
}

/** The workspace's flocks, in the air first by member count, then landed. */
export async function listFlocks(db: AnyDb, organizationId: string): Promise<FlockListRow[]> {
  // A grouped join, not a correlated sql subquery: drizzle renders a raw
  // `${flock.id}` reference inside a select subquery unqualified, where it
  // binds to flock_member's own id column and silently counts zero.
  const rows = await db
    .select({
      flockRow: flock,
      memberCount: sql<number>`count(${flockMember.id})::int`,
    })
    .from(flock)
    .leftJoin(flockMember, eq(flockMember.flockId, flock.id))
    .where(and(eq(flock.organizationId, organizationId), ne(flock.status, 'dismissed')))
    .groupBy(flock.id)
    .orderBy(desc(flock.createdAt));
  if (rows.length === 0) {
    return [];
  }
  const ids = rows.map((row) => row.flockRow.id);
  const [issues, flights] = await Promise.all([
    db
      .select()
      .from(flockIssue)
      .where(and(eq(flockIssue.organizationId, organizationId), inArray(flockIssue.flockId, ids))),
    db
      .select()
      .from(flockReturnFlight)
      .where(
        and(
          eq(flockReturnFlight.organizationId, organizationId),
          inArray(flockReturnFlight.flockId, ids),
        ),
      ),
  ]);
  const issueByFlock = new Map(issues.map((issue) => [issue.flockId, issue]));
  const flightByFlock = new Map(flights.map((flight) => [flight.flockId, flight]));
  return rows.map((row) => ({
    flock: row.flockRow,
    memberCount: row.memberCount,
    issue: issueByFlock.get(row.flockRow.id) ?? null,
    returnFlight: flightByFlock.get(row.flockRow.id) ?? null,
  }));
}

/** One flock by id, workspace-scoped, or undefined. */
export async function getFlock(
  db: AnyDb,
  organizationId: string,
  flockId: string,
): Promise<typeof flock.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(flock)
    .where(and(eq(flock.organizationId, organizationId), eq(flock.id, flockId)))
    .limit(1);
  return rows[0];
}

/** The flock's members: one conversation per person, newest first (K-4). */
export interface FlockMemberRow {
  conversationId: string;
  customerId: string;
  pigeonholeId: string;
  customerName: string;
  company: string | null;
  customerEmail: string | null;
  subject: string;
  firstMessageBody: string | null;
  lastMessageAt: Date;
  /** The channel the person used, from their first message. */
  channel: string | null;
}

export async function listFlockMembers(
  db: AnyDb,
  organizationId: string,
  flockId: string,
): Promise<FlockMemberRow[]> {
  return db
    .select({
      conversationId: conversation.id,
      customerId: conversation.customerId,
      pigeonholeId: conversation.pigeonholeId,
      customerName: customer.name,
      company: customer.company,
      customerEmail: customer.email,
      subject: conversation.subject,
      firstMessageBody: sql<string | null>`(
        select m.body from message m
        where m.conversation_id = ${conversation.id}
        order by m.created_at asc limit 1
      )`,
      lastMessageAt: conversation.lastMessageAt,
      channel: sql<string | null>`(
        select m.channel from message m
        where m.conversation_id = ${conversation.id}
        order by m.created_at asc limit 1
      )`,
    })
    .from(flockMember)
    .innerJoin(conversation, eq(conversation.id, flockMember.conversationId))
    .innerJoin(customer, eq(customer.id, conversation.customerId))
    .where(and(eq(flockMember.organizationId, organizationId), eq(flockMember.flockId, flockId)))
    .orderBy(desc(conversation.lastMessageAt));
}

/** The linked issue of a flock, or undefined. */
export async function getFlockIssue(
  db: AnyDb,
  organizationId: string,
  flockId: string,
): Promise<typeof flockIssue.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(flockIssue)
    .where(and(eq(flockIssue.organizationId, organizationId), eq(flockIssue.flockId, flockId)))
    .limit(1);
  return rows[0];
}

/** The Return flight of a flock, or undefined. */
export async function getReturnFlight(
  db: AnyDb,
  organizationId: string,
  flockId: string,
): Promise<typeof flockReturnFlight.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(flockReturnFlight)
    .where(
      and(
        eq(flockReturnFlight.organizationId, organizationId),
        eq(flockReturnFlight.flockId, flockId),
      ),
    )
    .limit(1);
  return rows[0];
}

/** The Return flight's change log, oldest first (K-7). */
export async function listReturnFlightEvents(
  db: AnyDb,
  organizationId: string,
  returnFlightId: string,
): Promise<(typeof flockReturnFlightEvent.$inferSelect)[]> {
  return db
    .select()
    .from(flockReturnFlightEvent)
    .where(
      and(
        eq(flockReturnFlightEvent.organizationId, organizationId),
        eq(flockReturnFlightEvent.returnFlightId, returnFlightId),
      ),
    )
    .orderBy(flockReturnFlightEvent.createdAt);
}

/** The newest event of one Return flight, with its actor's name (K-7). */
export async function getReturnFlightLastEvent(
  db: AnyDb,
  organizationId: string,
  returnFlightId: string,
): Promise<{
  event: string;
  actorName: string | null;
  createdAt: Date;
} | null> {
  const rows = await db
    .select({
      event: flockReturnFlightEvent.event,
      actorName: user.name,
      createdAt: flockReturnFlightEvent.createdAt,
    })
    .from(flockReturnFlightEvent)
    .leftJoin(user, eq(user.id, flockReturnFlightEvent.actorUserId))
    .where(
      and(
        eq(flockReturnFlightEvent.organizationId, organizationId),
        eq(flockReturnFlightEvent.returnFlightId, returnFlightId),
      ),
    )
    .orderBy(desc(flockReturnFlightEvent.createdAt))
    .limit(1);
  return rows[0] ?? null;
}

/** The notes one Return flight sent, with delivery state (K-9, K-11). */
export async function listReturnFlightNotes(
  db: AnyDb,
  organizationId: string,
  returnFlightId: string,
): Promise<(typeof flockReturnFlightNote.$inferSelect)[]> {
  return db
    .select()
    .from(flockReturnFlightNote)
    .where(
      and(
        eq(flockReturnFlightNote.organizationId, organizationId),
        eq(flockReturnFlightNote.returnFlightId, returnFlightId),
      ),
    );
}

/** The Return flight of a flock, created on first arm. */
export async function ensureReturnFlight(
  db: AnyDb,
  input: { organizationId: string; flockId: string },
): Promise<typeof flockReturnFlight.$inferSelect> {
  const existing = await getReturnFlight(db, input.organizationId, input.flockId);
  if (existing) {
    return existing;
  }
  const rows = await db
    .insert(flockReturnFlight)
    .values({
      id: randomUUID(),
      flockId: input.flockId,
      organizationId: input.organizationId,
      armed: true,
    })
    .returning();
  const created = rows[0];
  if (!created) {
    throw new Error(`Return flight for flock ${input.flockId} was not created`);
  }
  // The flight is born armed (K-7); its first log line says so.
  await recordReturnFlightEvent(db, {
    organizationId: input.organizationId,
    returnFlightId: created.id,
    event: 'armed',
  });
  return created;
}

/** One append-only Return flight event (K-7). */
export async function recordReturnFlightEvent(
  db: AnyDb,
  input: {
    organizationId: string;
    returnFlightId: string;
    event:
      | 'armed'
      | 'disarmed'
      | 'landed'
      | 'update_sent'
      | 'landing_comment'
      | 'landing_comment_sent';
    detail?: string;
    actorUserId?: string | null;
  },
): Promise<typeof flockReturnFlightEvent.$inferSelect> {
  const rows = await db
    .insert(flockReturnFlightEvent)
    .values({
      id: randomUUID(),
      returnFlightId: input.returnFlightId,
      organizationId: input.organizationId,
      event: input.event,
      detail: input.detail ?? null,
      actorUserId: input.actorUserId ?? null,
    })
    .returning();
  const inserted = rows[0];
  if (!inserted) {
    throw new Error('Return flight event insert returned no row');
  }
  return inserted;
}

/** Arm or disarm a Return flight (K-7); the log line is written beside it. */
export async function setReturnFlightArmed(
  db: AnyDb,
  input: { organizationId: string; flockId: string; armed: boolean; actorUserId?: string },
): Promise<typeof flockReturnFlight.$inferSelect> {
  const flight = await ensureReturnFlight(db, input);
  const rows = await db
    .update(flockReturnFlight)
    .set({ armed: input.armed })
    .where(
      and(
        eq(flockReturnFlight.organizationId, input.organizationId),
        eq(flockReturnFlight.id, flight.id),
      ),
    )
    .returning();
  const updated = rows[0];
  if (!updated) {
    throw new Error(`Return flight ${flight.id} was not updated`);
  }
  await recordReturnFlightEvent(db, {
    organizationId: input.organizationId,
    returnFlightId: flight.id,
    event: input.armed ? 'armed' : 'disarmed',
    actorUserId: input.actorUserId ?? null,
  });
  return updated;
}

/** Link a GitHub issue to a flock (K-6); Return flight arms itself (K-7). */
export async function linkFlockIssue(
  db: AnyDb,
  input: {
    organizationId: string;
    flockId: string;
    repo: string;
    issueNumber: number;
    issueStatus: IssueStatus;
    linkedById: string;
  },
): Promise<typeof flockIssue.$inferSelect> {
  const rows = await db
    .insert(flockIssue)
    .values({
      id: randomUUID(),
      flockId: input.flockId,
      organizationId: input.organizationId,
      repo: input.repo,
      issueNumber: input.issueNumber,
      issueStatus: input.issueStatus,
      linkedById: input.linkedById,
    })
    .onConflictDoUpdate({
      target: flockIssue.flockId,
      set: {
        repo: input.repo,
        issueNumber: input.issueNumber,
        issueStatus: input.issueStatus,
        linkedById: input.linkedById,
      },
    })
    .returning();
  const linked = rows[0];
  if (!linked) {
    throw new Error(`Issue link for flock ${input.flockId} was not created`);
  }
  const flight = await ensureReturnFlight(db, {
    organizationId: input.organizationId,
    flockId: input.flockId,
  });
  if (!flight.armed) {
    await setReturnFlightArmed(db, {
      organizationId: input.organizationId,
      flockId: input.flockId,
      armed: true,
      actorUserId: input.linkedById,
    });
  }
  return linked;
}

/** Add one conversation to a flock, once per person (K-5). */
export async function addFlockMember(
  db: AnyDb,
  input: { organizationId: string; flockId: string; conversationId: string },
): Promise<{ added: boolean }> {
  const rows = await db
    .insert(flockMember)
    .values({
      id: randomUUID(),
      flockId: input.flockId,
      conversationId: input.conversationId,
      organizationId: input.organizationId,
    })
    .onConflictDoNothing()
    .returning();
  return { added: rows.length > 0 };
}

/** Whether a conversation is already in a flock. */
export async function getFlockMembership(
  db: AnyDb,
  organizationId: string,
  conversationId: string,
): Promise<typeof flockMember.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(flockMember)
    .where(
      and(
        eq(flockMember.organizationId, organizationId),
        eq(flockMember.conversationId, conversationId),
      ),
    )
    .limit(1);
  return rows[0];
}

/**
 * Whether the customer already sits in the flock through any of their
 * conversations (K-5): the count is once per person, so a second thread
 * from the same customer never joins again.
 */
export async function customerIsFlockMember(
  db: AnyDb,
  organizationId: string,
  flockId: string,
  customerId: string,
): Promise<boolean> {
  const rows = await db
    .select({ id: flockMember.id })
    .from(flockMember)
    .innerJoin(conversation, eq(flockMember.conversationId, conversation.id))
    .where(
      and(
        eq(flockMember.organizationId, organizationId),
        eq(flockMember.flockId, flockId),
        eq(conversation.customerId, customerId),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/** The customer each of the named conversations belongs to (K-5 dedupe). */
export async function listConversationCustomers(
  db: AnyDb,
  organizationId: string,
  conversationIds: string[],
): Promise<{ id: string; customerId: string }[]> {
  if (conversationIds.length === 0) {
    return [];
  }
  return db
    .select({ id: conversation.id, customerId: conversation.customerId })
    .from(conversation)
    .where(
      and(
        eq(conversation.organizationId, organizationId),
        inArray(conversation.id, conversationIds),
      ),
    );
}

/** The open flocks whose fingerprint matches the text (K-5). */
export async function findOpenFlocksByFingerprint(
  db: AnyDb,
  organizationId: string,
): Promise<(typeof flock.$inferSelect)[]> {
  return db
    .select()
    .from(flock)
    .where(and(eq(flock.organizationId, organizationId), eq(flock.status, 'in_the_air')))
    .orderBy(desc(flock.createdAt));
}

/** Every workspace's open flocks with a linked issue — the cron's sweep (K-9). */
export async function findOpenFlocksWithIssue(
  db: AnyDb,
): Promise<{ organizationId: string; flockId: string }[]> {
  const rows = await db
    .select({ organizationId: flock.organizationId, flockId: flock.id })
    .from(flock)
    .innerJoin(flockIssue, eq(flockIssue.flockId, flock.id))
    .where(eq(flock.status, 'in_the_air'));
  return rows;
}

/** One flock by id alone — the checker's simulation route has no session. */
export async function getFlockById(
  db: AnyDb,
  flockId: string,
): Promise<typeof flock.$inferSelect | undefined> {
  const rows = await db.select().from(flock).where(eq(flock.id, flockId)).limit(1);
  return rows[0];
}

/** The workspace's hunches not yet dismissed and not yet flocks (K-2). */
export async function listOpenHunches(
  db: AnyDb,
  organizationId: string,
): Promise<(typeof flockHunch.$inferSelect)[]> {
  return db
    .select()
    .from(flockHunch)
    .where(
      and(
        eq(flockHunch.organizationId, organizationId),
        isNull(flockHunch.dismissedAt),
        isNull(flockHunch.flockId),
      ),
    )
    .orderBy(desc(flockHunch.createdAt));
}

/** One hunch by id, organization-scoped. */
export async function getHunch(
  db: AnyDb,
  organizationId: string,
  hunchId: string,
): Promise<typeof flockHunch.$inferSelect | null> {
  const rows = await db
    .select()
    .from(flockHunch)
    .where(and(eq(flockHunch.organizationId, organizationId), eq(flockHunch.id, hunchId)))
    .limit(1);
  return rows[0] ?? null;
}

/** The customer email behind each named conversation, for identity checks. */
export async function listConversationIdentities(
  db: AnyDb,
  organizationId: string,
  conversationIds: string[],
): Promise<{ conversationId: string; customerEmail: string | null }[]> {
  if (conversationIds.length === 0) {
    return [];
  }
  return db
    .select({ conversationId: conversation.id, customerEmail: customer.email })
    .from(conversation)
    .innerJoin(customer, eq(customer.id, conversation.customerId))
    .where(
      and(
        eq(conversation.organizationId, organizationId),
        inArray(conversation.id, conversationIds),
      ),
    );
}

/**
 * The incoming messages of the named conversations, one row each — the
 * hunch path's evidence re-check at "Make it a flock" time: the sample
 * was fixed when the hunch raised, but what counts as written evidence
 * is decided when a person acts on it.
 */
export async function listIncomingMessagesInConversations(
  db: AnyDb,
  organizationId: string,
  conversationIds: string[],
): Promise<IncomingMessageRow[]> {
  if (conversationIds.length === 0) {
    return [];
  }
  return db
    .select({
      conversationId: message.conversationId,
      customerId: conversation.customerId,
      body: message.body,
      channel: message.channel,
      createdAt: message.createdAt,
    })
    .from(message)
    .innerJoin(conversation, eq(conversation.id, message.conversationId))
    .where(
      and(
        eq(message.organizationId, organizationId),
        eq(message.direction, 'incoming'),
        inArray(message.conversationId, conversationIds),
      ),
    )
    .orderBy(message.createdAt);
}

/** The subjects of a set of conversations, in the order given. */
export async function listConversationSubjects(
  db: AnyDb,
  organizationId: string,
  conversationIds: string[],
): Promise<string[]> {
  if (conversationIds.length === 0) {
    return [];
  }
  const rows = await db
    .select({ id: conversation.id, subject: conversation.subject })
    .from(conversation)
    .where(
      and(
        eq(conversation.organizationId, organizationId),
        inArray(conversation.id, conversationIds),
      ),
    );
  const byId = new Map(rows.map((row) => [row.id, row.subject]));
  return conversationIds
    .map((id) => byId.get(id))
    .filter((subject): subject is string => subject !== null && subject !== undefined);
}

/** The hunch behind a fingerprint, created or existing. */
export async function upsertHunch(
  db: AnyDb,
  input: {
    organizationId: string;
    fingerprint: string;
    sampleSize: number;
    sampleConversationIds?: string[];
    /** Distinct customers behind the sample (K-3 counts people, not messages). */
    customerCount?: number;
  },
): Promise<typeof flockHunch.$inferSelect> {
  const rows = await db
    .insert(flockHunch)
    .values({
      id: randomUUID(),
      organizationId: input.organizationId,
      fingerprint: input.fingerprint,
      sampleSize: input.sampleSize,
      sampleConversationIds: input.sampleConversationIds,
      customerCount: input.customerCount ?? 0,
    })
    .onConflictDoUpdate({
      target: [flockHunch.organizationId, flockHunch.fingerprint],
      set: {
        sampleSize: input.sampleSize,
        sampleConversationIds: input.sampleConversationIds,
        customerCount: input.customerCount ?? 0,
      },
    })
    .returning();
  const row = rows[0];
  if (!row) {
    throw new Error(`Hunch for fingerprint ${input.fingerprint} was not saved`);
  }
  return row;
}

/** Dismiss a hunch once and forever (K-2): the timestamp is the tombstone. */
export async function dismissHunch(
  db: AnyDb,
  input: { organizationId: string; hunchId: string },
): Promise<typeof flockHunch.$inferSelect | undefined> {
  const rows = await db
    .update(flockHunch)
    .set({ dismissedAt: new Date() })
    .where(
      and(eq(flockHunch.organizationId, input.organizationId), eq(flockHunch.id, input.hunchId)),
    )
    .returning();
  return rows[0];
}

/** Attach a made-from-hunch flock to its hunch. */
export async function attachHunchToFlock(
  db: AnyDb,
  input: { organizationId: string; hunchId: string; flockId: string },
): Promise<void> {
  await db
    .update(flockHunch)
    .set({ flockId: input.flockId })
    .where(
      and(eq(flockHunch.organizationId, input.organizationId), eq(flockHunch.id, input.hunchId)),
    );
}

/** Create a flock (K-2's "Make it a flock", or a person's own). */
export async function createFlock(
  db: AnyDb,
  input: {
    organizationId: string;
    title: string;
    fingerprint?: string;
    hunchMessage?: string;
  },
): Promise<typeof flock.$inferSelect> {
  const rows = await db
    .insert(flock)
    .values({
      id: randomUUID(),
      organizationId: input.organizationId,
      title: input.title,
      status: 'in_the_air',
      fingerprint: input.fingerprint ?? null,
      hunchMessage: input.hunchMessage ?? null,
    })
    .returning();
  const created = rows[0];
  if (!created) {
    throw new Error(`Flock "${input.title}" was not created`);
  }
  return created;
}

/** Land a flock (K-9): status and the timestamp, once. */
export async function markFlockLanded(
  db: AnyDb,
  input: { organizationId: string; flockId: string; landedAt: Date },
): Promise<typeof flock.$inferSelect | undefined> {
  const rows = await db
    .update(flock)
    .set({ status: 'landed', landedAt: input.landedAt })
    .where(
      and(
        eq(flock.organizationId, input.organizationId),
        eq(flock.id, input.flockId),
        ne(flock.status, 'landed'),
      ),
    )
    .returning();
  return rows[0];
}

/** Update a linked issue's stored status (K-4's progress). */
export async function updateFlockIssueStatus(
  db: AnyDb,
  input: { organizationId: string; flockId: string; issueStatus: IssueStatus },
): Promise<void> {
  await db
    .update(flockIssue)
    .set({ issueStatus: input.issueStatus })
    .where(
      and(
        eq(flockIssue.organizationId, input.organizationId),
        eq(flockIssue.flockId, input.flockId),
      ),
    );
}

/** Record one personal note the Return flight sent (K-9). */
export async function recordReturnFlightNote(
  db: AnyDb,
  input: {
    organizationId: string;
    returnFlightId: string;
    conversationId: string;
    channel: string;
    delivered: boolean;
    failureReason?: string;
  },
): Promise<typeof flockReturnFlightNote.$inferSelect> {
  const rows = await db
    .insert(flockReturnFlightNote)
    .values({
      id: randomUUID(),
      returnFlightId: input.returnFlightId,
      conversationId: input.conversationId,
      organizationId: input.organizationId,
      channel: input.channel,
      delivered: input.delivered,
      failureReason: input.failureReason,
    })
    // The ledger is one row per person per flight (K-9's once-per-person
    // rule): a second update or a retry updates the row in place instead
    // of violating the unique index.
    .onConflictDoUpdate({
      target: [flockReturnFlightNote.returnFlightId, flockReturnFlightNote.conversationId],
      set: {
        delivered: input.delivered,
        failureReason: input.failureReason ?? null,
        createdAt: new Date(),
      },
    })
    .returning();
  const inserted = rows[0];
  if (!inserted) {
    throw new Error('Return flight note insert returned no row');
  }
  return inserted;
}

/** The pigeonhole names of a workspace, for the list card's chips. */
export async function getPigeonholeName(
  db: AnyDb,
  organizationId: string,
  pigeonholeId: string,
): Promise<string | undefined> {
  const rows = await db
    .select({ name: pigeonhole.name })
    .from(pigeonhole)
    .where(and(eq(pigeonhole.organizationId, organizationId), eq(pigeonhole.id, pigeonholeId)))
    .limit(1);
  return rows[0]?.name;
}

/** Every hunch of the workspace, dismissed ones included (K-3's never-again check). */
export async function listHunches(
  db: AnyDb,
  organizationId: string,
): Promise<(typeof flockHunch.$inferSelect)[]> {
  return db
    .select()
    .from(flockHunch)
    .where(eq(flockHunch.organizationId, organizationId))
    .orderBy(desc(flockHunch.createdAt));
}

/** The workspace's incoming messages since a moment, one row each (K-3). */
export interface IncomingMessageRow {
  conversationId: string;
  customerId: string;
  body: string;
  /** The channel the message arrived on (chat taps are excluded from evidence). */
  channel: string;
  createdAt: Date;
}

export async function listIncomingMessagesSince(
  db: AnyDb,
  organizationId: string,
  since: Date,
): Promise<IncomingMessageRow[]> {
  return db
    .select({
      conversationId: message.conversationId,
      customerId: conversation.customerId,
      body: message.body,
      channel: message.channel,
      createdAt: message.createdAt,
    })
    .from(message)
    .innerJoin(conversation, eq(conversation.id, message.conversationId))
    .where(
      and(
        eq(message.organizationId, organizationId),
        eq(message.direction, 'incoming'),
        gte(message.createdAt, since),
      ),
    )
    .orderBy(message.createdAt);
}

/** Write the flight's landing outcome (K-11): how many notes failed. */
export async function setReturnFlightOutcome(
  db: AnyDb,
  input: {
    organizationId: string;
    returnFlightId: string;
    outcome: string;
    failedCount: number;
  },
): Promise<void> {
  await db
    .update(flockReturnFlight)
    .set({ outcome: input.outcome, failedCount: input.failedCount })
    .where(
      and(
        eq(flockReturnFlight.organizationId, input.organizationId),
        eq(flockReturnFlight.id, input.returnFlightId),
      ),
    );
}

/** The notes of one Return flight that were not delivered (K-11's retry list). */
export async function listUndeliveredReturnFlightNotes(
  db: AnyDb,
  organizationId: string,
  returnFlightId: string,
): Promise<(typeof flockReturnFlightNote.$inferSelect)[]> {
  return db
    .select()
    .from(flockReturnFlightNote)
    .where(
      and(
        eq(flockReturnFlightNote.organizationId, organizationId),
        eq(flockReturnFlightNote.returnFlightId, returnFlightId),
        eq(flockReturnFlightNote.delivered, false),
      ),
    );
}

/**
 * Record a retry of one person's note (K-11): the per-person ledger stays
 * one row per person — the unique index turns the retry into an update of
 * the delivered state, so nobody is ever counted twice.
 */
export async function recordReturnFlightNoteRetry(
  db: AnyDb,
  input: {
    organizationId: string;
    returnFlightId: string;
    conversationId: string;
    channel: string;
    delivered: boolean;
    failureReason?: string;
  },
): Promise<typeof flockReturnFlightNote.$inferSelect> {
  const rows = await db
    .insert(flockReturnFlightNote)
    .values({
      id: randomUUID(),
      returnFlightId: input.returnFlightId,
      conversationId: input.conversationId,
      organizationId: input.organizationId,
      channel: input.channel,
      delivered: input.delivered,
      failureReason: input.failureReason,
    })
    .onConflictDoUpdate({
      target: [flockReturnFlightNote.returnFlightId, flockReturnFlightNote.conversationId],
      set: {
        delivered: input.delivered,
        failureReason: input.failureReason ?? null,
        createdAt: new Date(),
      },
    })
    .returning();
  const row = rows[0];
  if (!row) {
    throw new Error('Return flight note retry returned no row');
  }
  return row;
}

/** One flock-wide update (K-12): the words, who sent them, how many went out. */
export async function recordFlockUpdate(
  db: AnyDb,
  input: {
    organizationId: string;
    flockId: string;
    body: string;
    sentById: string | null;
    sentByName: string;
    toldCount: number;
    failedCount: number;
  },
): Promise<typeof flockUpdate.$inferSelect> {
  const rows = await db
    .insert(flockUpdate)
    .values({
      id: randomUUID(),
      flockId: input.flockId,
      organizationId: input.organizationId,
      body: input.body,
      sentById: input.sentById,
      sentByName: input.sentByName,
      toldCount: input.toldCount,
      failedCount: input.failedCount,
    })
    .returning();
  const inserted = rows[0];
  if (!inserted) {
    throw new Error('Flock update insert returned no row');
  }
  return inserted;
}

/** A flock's updates, oldest first (K-12's "Said to the flock so far"). */
export async function listFlockUpdates(
  db: AnyDb,
  organizationId: string,
  flockId: string,
): Promise<(typeof flockUpdate.$inferSelect)[]> {
  return db
    .select()
    .from(flockUpdate)
    .where(and(eq(flockUpdate.organizationId, organizationId), eq(flockUpdate.flockId, flockId)))
    .orderBy(flockUpdate.createdAt);
}
