/**
 * Data access for the Ami screen and pigeonhole settings (T6, W-41..W-49):
 * the workspace-level activity log, house rules, pigeonhole editing, and
 * the workspace rename. The activity log stays append only — this module
 * exposes an insert (through `recordActivity`) and reads, never an update
 * or delete of log rows.
 */
import { and, desc, eq, gte, inArray, like, lt, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { ACTIVITY_PAGE_SIZE, olderThanCursor, type ActivityCursor } from './activity-paging';
import { getOrganization } from './workspace';
import { memberUserJoin } from './scoping';
import { isPartnershipPitch } from '@/core/shared/partnership';
import { countWorkspaceConversations } from './queue';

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

/** The workspace's log row, with the names a row names. */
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
  /** The assignee's name, for the assigned headline (the T6 re-walk). */
  assigneeName: string | null;
  /** The person who approved the send, for the approved-send chip. */
  draftApprovedByName: string | null;
}

/**
 * The workspace's log, newest first (W-41), with the names a row names.
 * Paged: one `ACTIVITY_PAGE_SIZE` page per read, the
 * `cursor` marking where the next older page starts, so a busy workspace
 * can still reach its history.
 */
export async function listWorkspaceActivity(
  db: AnyDb,
  organizationId: string,
  cursor: ActivityCursor | null = null,
  limit = ACTIVITY_PAGE_SIZE,
): Promise<ActivityRow[]> {
  // The hole owner is a second user join (the first is the actor), so it
  // gets its own alias. The assignee is a third (the assigned headline
  // names the person the conversation went to, not the customer).
  const holeOwner = alias(user, 'hole_owner');
  const assignee = alias(user, 'assignee');
  // A fourth user join: the person who approved the conversation's draft
  // for send, so an approved send can log as "Sent after Wren approved"
  // instead of claiming Ami sent alone.
  const approver = alias(user, 'draft_approver');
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
      // The assignee's name, so the assigned headline names the person
      // the conversation went to (the T6 re-walk's 'Slack user' defect).
      assigneeName: assignee.name,
      // The approver's name for the approved-send chip: it joins
      // through the conversation's latest draft, so a send Ami made alone
      // reads null and keeps its own words.
      draftApprovedByName: approver.name,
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
    // CK-4: a conversation can hold several non-sent drafts (set-aside,
    // failed, re-drafted); joining them plain fanned every activity row
    // out once per draft — one press of Done rendered two identical log
    // lines. The join correlates to the conversation's latest draft, so
    // one entry is one row.
    .leftJoin(
      amiDraft,
      and(
        eq(amiDraft.conversationId, conversation.id),
        sql`${amiDraft.id} = (
          select d.id from ami_draft d
          where d.conversation_id = ${conversation.id}
          order by d.created_at desc
          limit 1
        )`,
      ),
    )
    // The hole owner joins through the pigeonhole's owner id; aliased so
    // the actor's user join stays separate.
    .leftJoin(holeOwner, eq(pigeonhole.ownerId, holeOwner.id))
    // The assignee joins through the conversation's assignee id — the
    // same workspace-scoped conversation join the subject comes from.
    .leftJoin(assignee, eq(conversation.assignedToId, assignee.id))
    // The draft approver joins through the latest draft's approvedById,
    // aliased so the other user joins stay separate.
    .leftJoin(approver, eq(amiDraft.approvedById, approver.id))
    .where(
      and(
        eq(activityLog.organizationId, organizationId),
        cursor ? olderThanCursor(cursor) : undefined,
      ),
    )
    .orderBy(desc(activityLog.createdAt), desc(activityLog.id))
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
    tuned: boolean;
  }>,
): Promise<void> {
  await db
    .update(pigeonhole)
    .set(patch)
    .where(and(eq(pigeonhole.organizationId, organizationId), eq(pigeonhole.id, pigeonholeId)));
}

/**
 * The hole's current autonomy level, or null when the id is unknown in this
 * workspace. The tune marker (CK-2 retest, Dec 2026) compares the incoming
 * level against this — a settings change that actually moves the level is
 * what sets `tuned`, so the setup release never rewrites the choice back.
 */
export async function getPigeonholeAutonomy(
  db: AnyDb,
  input: { organizationId: string; pigeonholeId: string },
): Promise<string | null> {
  const [row] = await db
    .select({ autonomy: pigeonhole.autonomy })
    .from(pigeonhole)
    .where(
      and(
        eq(pigeonhole.organizationId, input.organizationId),
        eq(pigeonhole.id, input.pigeonholeId),
      ),
    )
    .limit(1);
  return row?.autonomy ?? null;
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

/** Store the workspace's what-Ami-reads choice (issue #333). */
export async function setAmiReading(
  db: AnyDb,
  organizationId: string,
  amiReading: string,
): Promise<void> {
  await db.update(organization).set({ amiReading }).where(eq(organization.id, organizationId));
}

export async function getOrganizationRow(db: AnyDb, organizationId: string) {
  return getOrganization(db, organizationId);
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

/** The workspace's latest moment of real Ami work, for the shared stats anchor. */
export async function getLatestAmiWorkAt(db: AnyDb, organizationId: string): Promise<Date | null> {
  // Ami's work is a sort, draft, send or handoff it made itself — not the
  // workspace's bookkeeping. A rule added or a pause toggled a moment ago
  // is activity, but it is not work, and letting it set the stats' anchor
  // dragged the Ami screen to a day with no work: the W-41 zeros.
  const [amiActivity, drafts, amiMessages, handoffs] = await Promise.all([
    db
      .select({ latest: sql<Date | null>`max(${activityLog.createdAt})` })
      .from(activityLog)
      .where(and(eq(activityLog.organizationId, organizationId), eq(activityLog.actorType, 'ami'))),
    db
      .select({ latest: sql<Date | null>`max(${amiDraft.createdAt})` })
      .from(amiDraft)
      .innerJoin(conversation, eq(amiDraft.conversationId, conversation.id))
      .where(eq(conversation.organizationId, organizationId)),
    db
      .select({ latest: sql<Date | null>`max(${message.createdAt})` })
      .from(message)
      .where(and(eq(message.organizationId, organizationId), eq(message.sentByType, 'ami'))),
    db
      .select({ latest: sql<Date | null>`max(${handoff.createdAt})` })
      .from(handoff)
      .where(eq(handoff.organizationId, organizationId)),
  ]);
  const candidates = [amiActivity, drafts, amiMessages, handoffs].flatMap((rows) =>
    rows[0]?.latest ? [new Date(rows[0].latest)] : [],
  );
  if (candidates.length === 0) return null;
  return new Date(Math.max(...candidates.map((at) => at.getTime())));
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
  /** Mean minutes from a conversation's arrival to its first reply; null when none. */
  firstReplyMinutes: number | null;
  /** Day one (woc_empty2): the workspace has never held a conversation. */
  firstDay: boolean;
}

function startOfUtcDay(at: Date): Date {
  return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()));
}

/**
 * The UTC day the Ami stats describe: the workspace's latest day of real
 * Ami work when it is earlier than today (the demo), else today. The
 * anchor reads work — Ami's own activity, drafts, Ami sends, handoffs —
 * not any activity row: bookkeeping (a rule added, a pause toggled) is
 * not work, and letting it set the anchor dragged the screen to a day
 * with no work, the W-41 zeros. The shell's sidebar count reads the same
 * anchor (core/shell/counts), so the chip and the page never disagree
 * (fidelity row 7).
 */
export function amiStatsAnchorDay(latestWorkAt: Date | null, now: Date): Date {
  const today = startOfUtcDay(now);
  if (latestWorkAt === null) return today;
  const latest = startOfUtcDay(latestWorkAt);
  return latest.getTime() > today.getTime() ? today : latest;
}

export async function getAmiDayStats(
  db: AnyDb,
  organizationId: string,
  now: Date = new Date(),
): Promise<AmiDayStats> {
  // The workspace's latest Ami work sets the day the stats describe: a
  // live workspace reads today, and a workspace whose last day of work
  // was seeded earlier (the demo) reads that day instead of zeros.
  const latest = await getLatestAmiWorkAt(db, organizationId);
  const anchorDay = amiStatsAnchorDay(latest, now);
  const nextDay = new Date(anchorDay.getTime() + 24 * 60 * 60 * 1000);

  // The stat semantics are the criterion's story (W-41): "answered alone"
  // counts the replies Ami sent with no person approving — an approved
  // send is a person's answer Ami wrote, not an alone one — and
  // "drafted for a person to approve" counts every draft written that was
  // not sent alone, waiting or already approved.
  const [answeredRows, draftedRows, handedRows, replyRows] = await Promise.all([
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(message)
      .where(
        and(
          eq(message.organizationId, organizationId),
          eq(message.sentByType, 'ami'),
          sql`${message.approvedByUserId} is null`,
          // W-8: a handoff's holding reply is a handoff, not an answer. The
          // conversation's handoff note carries the reply's words (its
          // holding_reply_body), and the seed and the pipeline both pair the
          // bodies exactly; the two inserts' timestamps can drift apart, so
          // the body is the honest join.
          sql`not exists (
            select 1 from ${handoff} h
            where h.conversation_id = ${message.conversationId}
              and h.holding_reply_body = ${message.body}
          )`,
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
          eq(amiDraft.senderType, 'ami'),
          // A draft counts while a person's approval is still part of its
          // story: waiting, approved-then-sent, failed, set aside. A draft
          // Ami sent alone never waited for anyone.
          sql`${amiDraft.status} <> 'sent' or ${amiDraft.approvedById} is not null`,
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

  // The prototype's "typical first reply" is the day's mean, not the
  // median: the seeded day's 1-minute gaps read as 2 min only as a mean.
  const gaps = replyRows
    .map((row) => (new Date(row.firstReply).getTime() - new Date(row.createdAt).getTime()) / 60000)
    .filter((minutes) => minutes >= 0);
  const meanGap = gaps.length === 0 ? null : gaps.reduce((sum, m) => sum + m, 0) / gaps.length;
  const firstReplyMinutes = meanGap === null ? null : Math.round(meanGap);

  return {
    anchorDay,
    answeredAlone: answeredRows[0]?.n ?? 0,
    drafted: draftedRows[0]?.n ?? 0,
    handedOff: handedRows[0]?.n ?? 0,
    firstReplyMinutes,
    firstDay: (await countWorkspaceConversations(db, organizationId)) === 0,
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
    .innerJoin(user, memberUserJoin)
    .where(eq(member.organizationId, organizationId))
    .orderBy(user.name);
}

/**
 * The real number behind the Partnerships suggestion (CK-3): how many
 * distinct conversations filed under How-to this month hold a message
 * that reads as a partnership pitch. The rows decide whether the
 * suggestion shows at all — a workspace with three conversations never
 * sees the prototype's eleven. The pitch test is the same
 * `isPartnershipPitch` the banner's words assume, applied in TypeScript
 * so the regex has exactly one home; the query narrows to this month's
 * How-to messages first so the scan stays small.
 */
export async function countPartnershipPitchesInHowTo(
  db: AnyDb,
  organizationId: string,
  since: Date,
): Promise<number> {
  // Either spelling the product produces (setup vs seed), same as the
  // handoff guard's two keys.
  const holes = await db
    .select({ id: pigeonhole.id })
    .from(pigeonhole)
    .where(
      and(
        eq(pigeonhole.organizationId, organizationId),
        inArray(pigeonhole.nameKey, ['how-to', 'how_to']),
      ),
    );
  if (holes.length === 0) return 0;
  const rows = await db
    .select({ conversationId: message.conversationId, body: message.body })
    .from(message)
    .innerJoin(conversation, eq(message.conversationId, conversation.id))
    .where(
      and(
        eq(message.organizationId, organizationId),
        inArray(
          conversation.pigeonholeId,
          holes.map((hole) => hole.id),
        ),
        gte(message.createdAt, since),
      ),
    );
  const pitched = new Set(
    rows.filter((row) => isPartnershipPitch(row.body)).map((row) => row.conversationId),
  );
  return pitched.size;
}
