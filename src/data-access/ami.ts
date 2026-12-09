/**
 * Data access for the Ami screen and pigeonhole settings (T6, W-41..W-49):
 * the workspace-level activity log, house rules, pigeonhole editing, and
 * the workspace rename. The activity log stays append only — this module
 * exposes an insert (through `recordActivity`) and reads, never an update
 * or delete of log rows.
 */
import { and, desc, eq, gte, like, lt, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import {
  activityLog,
  amiDraft,
  conversation,
  customer,
  handoff,
  houseRule,
  member,
  message,
  organization,
  pigeonhole,
  user,
} from '@/db/schema';
import type { ActivityLogEntry } from '@/db/schema';
import type { AnyDb } from '@/data-access/types';

// The append-only log insert lives with the conversation data access (W-42);
// the tune-ami domain writes through the same function so the log has one
// writer and no update or delete path anywhere.
export { recordActivity } from '@/data-access/inbox';

/** The workspace's log, newest first (W-41), with the names a row names. */
export interface ActivityRow {
  entry: ActivityLogEntry;
  /** The acting person's name when the actor was a person. */
  actorName: string | null;
  /** The conversation's subject and customer, when the row has one. */
  subject: string | null;
  customerName: string | null;
  /** The conversation's pigeonhole name, when it has one. */
  pigeonholeName: string | null;
  /** The conversation's hole owner's name, for the handoff chip (row 7). */
  holeOwnerName: string | null;
  /** The conversation's draft refund amount, when its draft carries one. */
  draftRefundCents: number | null;
}

export async function listWorkspaceActivity(
  db: AnyDb,
  organizationId: string,
  limit = 30,
): Promise<ActivityRow[]> {
  // The hole owner is a second user join (the first is the actor), so it
  // gets its own alias.
  const holeOwner = alias(user, 'hole_owner');
  const rows = await db
    .select({
      entry: activityLog,
      actorName: user.name,
      subject: conversation.subject,
      customerName: customer.name,
      pigeonholeName: pigeonhole.name,
      // The hole owner's first name words the "Handed to Wren" chip
      // (fidelity row 7); the conversation's hole, not the actor's.
      holeOwnerName: holeOwner.name,
      // Whether the conversation's draft carries a refund, so the drafted
      // headline can say "a refund reply" as the prototype does.
      draftRefundCents: amiDraft.refundAmountCents,
    })
    .from(activityLog)
    .leftJoin(user, eq(activityLog.actorUserId, user.id))
    // The conversation join stays inside the workspace: a row written with a
    // foreign conversation id must not surface that conversation's subject,
    // customer or pigeonhole through this feed (W-63).
    .leftJoin(
      conversation,
      and(
        eq(activityLog.conversationId, conversation.id),
        eq(conversation.organizationId, activityLog.organizationId),
      ),
    )
    .leftJoin(customer, eq(conversation.customerId, customer.id))
    .leftJoin(pigeonhole, eq(conversation.pigeonholeId, pigeonhole.id))
    .leftJoin(amiDraft, eq(amiDraft.conversationId, conversation.id))
    // The hole owner joins through the pigeonhole's owner id; aliased so
    // the actor's user join stays separate.
    .leftJoin(holeOwner, eq(pigeonhole.ownerId, holeOwner.id))
    .where(eq(activityLog.organizationId, organizationId))
    .orderBy(desc(activityLog.createdAt))
    .limit(limit);
  return rows;
}

/** The workspace's house rules, oldest first (the prototype's order). */
export async function listHouseRules(db: AnyDb, organizationId: string) {
  return db
    .select()
    .from(houseRule)
    .where(eq(houseRule.organizationId, organizationId))
    .orderBy(houseRule.createdAt);
}

export async function insertHouseRule(
  db: AnyDb,
  input: { organizationId: string; text: string; createdById: string | null },
) {
  const rows = await db
    .insert(houseRule)
    .values({
      id: `hr-${crypto.randomUUID()}`,
      organizationId: input.organizationId,
      text: input.text,
      createdById: input.createdById,
    })
    .returning();
  return rows[0];
}

export async function deleteHouseRule(db: AnyDb, organizationId: string, id: string) {
  const rows = await db
    .delete(houseRule)
    .where(and(eq(houseRule.organizationId, organizationId), eq(houseRule.id, id)))
    .returning();
  return rows[0];
}

export async function countHouseRules(db: AnyDb, organizationId: string): Promise<number> {
  const rows = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(houseRule)
    .where(eq(houseRule.organizationId, organizationId));
  return rows[0]?.n ?? 0;
}

/** The workspace's pigeonholes with their owner's name, in sidebar order. */
export async function listPigeonholesWithOwners(
  db: AnyDb,
  organizationId: string,
): Promise<Array<{ hole: typeof pigeonhole.$inferSelect; ownerName: string | null }>> {
  const rows = await db
    .select({ hole: pigeonhole, ownerName: user.name })
    .from(pigeonhole)
    .leftJoin(user, eq(pigeonhole.ownerId, user.id))
    .where(eq(pigeonhole.organizationId, organizationId))
    .orderBy(pigeonhole.sortOrder);
  return rows;
}

/**
 * The exact-duplicate check behind W-47's refusal: a name that matches an
 * existing pigeonhole in any case or spacing is taken. Names compare on
 * their collapsed key (letters and digits, lowercased), so the domain
 * collapses both the candidate and every stored nameKey.
 */
export async function listPigeonholeNameKeys(
  db: AnyDb,
  organizationId: string,
): Promise<Array<{ id: string; nameKey: string }>> {
  return db
    .select({ id: pigeonhole.id, nameKey: pigeonhole.nameKey })
    .from(pigeonhole)
    .where(eq(pigeonhole.organizationId, organizationId));
}

export async function nextPigeonholeSortOrder(db: AnyDb, organizationId: string): Promise<number> {
  const rows = await db
    .select({ max: sql<number | null>`max(${pigeonhole.sortOrder})` })
    .from(pigeonhole)
    .where(eq(pigeonhole.organizationId, organizationId));
  return (rows[0]?.max ?? -1) + 1;
}

export async function insertPigeonhole(
  db: AnyDb,
  input: Omit<typeof pigeonhole.$inferInsert, 'id'>,
): Promise<typeof pigeonhole.$inferSelect> {
  const rows = await db
    .insert(pigeonhole)
    .values({ ...input, id: `ph-${crypto.randomUUID()}` })
    .returning();
  const inserted = rows[0];
  if (!inserted) {
    throw new Error('pigeonhole insert returned no row');
  }
  return inserted;
}

export async function updatePigeonhole(
  db: AnyDb,
  organizationId: string,
  pigeonholeId: string,
  patch: Partial<{
    name: string;
    nameKey: string;
    description: string;
    ownerId: string | null;
    goesTo: string | null;
    autonomy: string;
  }>,
): Promise<void> {
  await db
    .update(pigeonhole)
    .set(patch)
    .where(and(eq(pigeonhole.organizationId, organizationId), eq(pigeonhole.id, pigeonholeId)));
}

/** The workspace rename (W-49): one row, every screen reads it fresh. */
export async function renameOrganization(
  db: AnyDb,
  organizationId: string,
  name: string,
): Promise<void> {
  await db.update(organization).set({ name }).where(eq(organization.id, organizationId));
}

export async function setAmiPausedAt(
  db: AnyDb,
  organizationId: string,
  amiPausedAt: Date | null,
): Promise<void> {
  await db.update(organization).set({ amiPausedAt }).where(eq(organization.id, organizationId));
}

export async function getOrganizationRow(db: AnyDb, organizationId: string) {
  const rows = await db
    .select()
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  return rows[0];
}

/**
 * The latest "Ami paused" log row with the actor's name (W-43): the paused
 * header names who paused Ami and when. Ami's resume writes its own row,
 * so a paused workspace always finds the pause that is still in force.
 */
export async function getLatestPauseEntry(db: AnyDb, organizationId: string) {
  const rows = await db
    .select({ entry: activityLog, actorName: user.name })
    .from(activityLog)
    .leftJoin(user, eq(activityLog.actorUserId, user.id))
    .where(
      and(eq(activityLog.organizationId, organizationId), like(activityLog.detail, 'Ami paused%')),
    )
    .orderBy(desc(activityLog.createdAt))
    .limit(1);
  return rows[0];
}

/** The workspace's latest activity-log moment, for the shared stats anchor. */
export async function getLatestActivityAt(db: AnyDb, organizationId: string): Promise<Date | null> {
  const rows = await db
    .select({ latest: sql<Date | null>`max(${activityLog.createdAt})` })
    .from(activityLog)
    .where(eq(activityLog.organizationId, organizationId));
  return rows[0]?.latest ? new Date(rows[0].latest) : null;
}

/**
 * The Ami screen's day stats (W-41), computed over one anchor UTC day:
 * replies Ami sent alone, drafts it wrote for approval, conversations it
 * handed to a person, and the typical first-reply time in minutes.
 */
export interface AmiDayStats {
  anchorDay: Date;
  answeredAlone: number;
  drafted: number;
  handedOff: number;
  /** Median minutes from a conversation's arrival to its first reply; null when none. */
  firstReplyMinutes: number | null;
}

function startOfUtcDay(at: Date): Date {
  return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()));
}

/**
 * The UTC day the Ami stats describe: the workspace's latest activity day
 * when it is seeded earlier than today (the demo), else today. The shell's
 * sidebar count reads the same anchor (core/shell/counts), so the sidebar
 * chip and the page's stats can never disagree (fidelity row 7).
 */
export function amiStatsAnchorDay(latestActivityAt: Date | null, now: Date): Date {
  const today = startOfUtcDay(now);
  if (latestActivityAt === null) return today;
  const latest = startOfUtcDay(latestActivityAt);
  return latest.getTime() > today.getTime() ? today : latest;
}

export async function getAmiDayStats(
  db: AnyDb,
  organizationId: string,
  now: Date = new Date(),
): Promise<AmiDayStats> {
  // The workspace's latest activity sets the day the stats describe: a
  // live workspace reads today, and a workspace whose last day was seeded
  // earlier (the demo) reads that day instead of permanent zeros.
  const latestRows = await db
    .select({ latest: sql<Date | null>`max(${activityLog.createdAt})` })
    .from(activityLog)
    .where(eq(activityLog.organizationId, organizationId));
  const latest = latestRows[0]?.latest ? new Date(latestRows[0].latest) : null;
  const anchorDay = amiStatsAnchorDay(latest, now);
  const nextDay = new Date(anchorDay.getTime() + 24 * 60 * 60 * 1000);

  const [answeredRows, draftedRows, handedRows, replyRows] = await Promise.all([
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(message)
      .where(
        and(
          eq(message.organizationId, organizationId),
          eq(message.sentByType, 'ami'),
          gte(message.createdAt, anchorDay),
          lt(message.createdAt, nextDay),
        ),
      ),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(amiDraft)
      .innerJoin(conversation, eq(amiDraft.conversationId, conversation.id))
      .where(
        and(
          eq(conversation.organizationId, organizationId),
          gte(amiDraft.createdAt, anchorDay),
          lt(amiDraft.createdAt, nextDay),
        ),
      ),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(handoff)
      .where(
        and(
          eq(handoff.organizationId, organizationId),
          gte(handoff.createdAt, anchorDay),
          lt(handoff.createdAt, nextDay),
        ),
      ),
    db
      .select({
        createdAt: conversation.createdAt,
        firstReply: sql<Date>`min(${message.createdAt})`,
      })
      .from(conversation)
      .innerJoin(message, eq(message.conversationId, conversation.id))
      .where(
        and(
          eq(conversation.organizationId, organizationId),
          eq(message.direction, 'outgoing'),
          gte(conversation.createdAt, anchorDay),
          lt(conversation.createdAt, nextDay),
        ),
      )
      .groupBy(conversation.id, conversation.createdAt),
  ]);

  const gaps = replyRows
    .map((row) => (new Date(row.firstReply).getTime() - new Date(row.createdAt).getTime()) / 60000)
    .filter((minutes) => minutes >= 0)
    .sort((a, b) => a - b);
  const medianGap = gaps[Math.floor((gaps.length - 1) / 2)] ?? gaps[0];
  const firstReplyMinutes = medianGap === undefined ? null : Math.round(medianGap);

  return {
    anchorDay,
    answeredAlone: answeredRows[0]?.n ?? 0,
    drafted: draftedRows[0]?.n ?? 0,
    handedOff: handedRows[0]?.n ?? 0,
    firstReplyMinutes,
  };
}

/** The members the settings dialogs offer as destinations (W-45). */
export async function listMemberNames(
  db: AnyDb,
  organizationId: string,
): Promise<Array<{ id: string; name: string }>> {
  return db
    .select({ id: user.id, name: user.name })
    .from(member)
    .innerJoin(user, eq(member.userId, user.id))
    .where(eq(member.organizationId, organizationId))
    .orderBy(user.name);
}
