/**
 * Conversation data access: the queue, the thread, the moves and states a
 * person or Ami applies, and the activity log those acts append to
 * (W-14 to W-19, W-41, W-42). Split out of inbox.ts per the audit's
 * oversized-modules table; every function keeps its signature. Every
 * function takes `organizationId` and filters on it — scope by
 * construction, never by remembering (AGENTS.md, W-63).
 */
import { and, desc, eq, inArray, isNotNull, isNull, notExists, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { randomUUID } from 'node:crypto';

import { inQueue } from './scoping';
import { ACTIVITY_PAGE_SIZE, olderThanCursor, type ActivityCursor } from './activity-paging';

import {
  activityLog,
  amiDraft,
  conversation,
  conversationLoopIn,
  handoff,
  member,
  message,
  pigeonhole,
  user,
} from '@/db/schema';
import type { ActivityLogEntry, NewActivityLogEntry } from '@/db/schema';
import type { ConversationStatus } from '@/core/shared/enums';
import type { AnyDb } from './types';

/** The user table joined twice for loop-ins: who was looped in, who acted. */
const loopedInUser = alias(user, 'looped_in_user');
const actorUser = alias(user, 'loop_in_actor');
export async function listQueue(
  db: AnyDb,
  organizationId: string,
  pigeonholeId: string,
): Promise<(typeof conversation.$inferSelect)[]> {
  return db
    .select()
    .from(conversation)
    .where(
      and(
        eq(conversation.organizationId, organizationId),
        eq(conversation.pigeonholeId, pigeonholeId),
        inQueue,
      ),
    )
    .orderBy(desc(conversation.lastMessageAt));
}

export async function countQueue(
  db: AnyDb,
  organizationId: string,
  pigeonholeId: string,
): Promise<number> {
  const rows = await db
    .select({ id: conversation.id })
    .from(conversation)
    .where(
      and(
        eq(conversation.organizationId, organizationId),
        eq(conversation.pigeonholeId, pigeonholeId),
        inQueue,
      ),
    );
  return rows.length;
}

export async function getConversation(
  db: AnyDb,
  organizationId: string,
  conversationId: string,
): Promise<typeof conversation.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(conversation)
    .where(
      and(eq(conversation.organizationId, organizationId), eq(conversation.id, conversationId)),
    )
    .limit(1);
  return rows[0];
}

/** The handoff note Ami wrote for one conversation, or null (W-35, W-36). */
export async function getHandoffForConversation(
  db: AnyDb,
  organizationId: string,
  conversationId: string,
): Promise<typeof handoff.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(handoff)
    .where(
      and(eq(handoff.organizationId, organizationId), eq(handoff.conversationId, conversationId)),
    )
    .limit(1);
  return rows[0];
}

/**
 * Write or revise the handoff note for one conversation (CK-4): the note
 * is one per conversation, revised in place — until now only the seed
 * wrote rows here, so the "handed to a human, with notes" stat read 0
 * however many real handoffs happened. Every Ami step-back writes its
 * note; the stat counts the rows, so the number says what happened.
 */
export async function upsertHandoffNote(
  db: AnyDb,
  input: {
    organizationId: string;
    conversationId: string;
    theRule: string;
    theFacts: string;
    worthKnowing?: string | null;
    holdingReplySentAt?: Date | null;
    holdingReplyBody?: string | null;
  },
): Promise<void> {
  const values = {
    id: randomUUID(),
    organizationId: input.organizationId,
    conversationId: input.conversationId,
    theRule: input.theRule,
    theFacts: input.theFacts,
    worthKnowing: input.worthKnowing ?? null,
    holdingReplySentAt: input.holdingReplySentAt ?? null,
    holdingReplyBody: input.holdingReplyBody ?? null,
    createdAt: new Date(),
  };
  await db
    .insert(handoff)
    .values(values)
    .onConflictDoUpdate({
      target: handoff.conversationId,
      set: {
        theRule: values.theRule,
        theFacts: values.theFacts,
        worthKnowing: values.worthKnowing,
        holdingReplySentAt: values.holdingReplySentAt,
        holdingReplyBody: values.holdingReplyBody,
        createdAt: values.createdAt,
      },
    });
}

/**
 * The loop-ins recorded for one conversation (W-38), oldest first, with the
 * looped-in person's and the actor's names for the display rows. The user
 * table is joined twice under aliases — once for the person looped in, once
 * for the actor who looped them.
 */
export async function listLoopInsForConversation(
  db: AnyDb,
  organizationId: string,
  conversationId: string,
): Promise<
  {
    id: string;
    loopedInName: string;
    actorName: string | null;
    suggestedByAmi: boolean;
    at: Date;
  }[]
> {
  return db
    .select({
      id: conversationLoopIn.id,
      loopedInName: loopedInUser.name,
      actorName: actorUser.name,
      suggestedByAmi: conversationLoopIn.suggestedByAmi,
      at: conversationLoopIn.createdAt,
    })
    .from(conversationLoopIn)
    .innerJoin(loopedInUser, eq(loopedInUser.id, conversationLoopIn.loopedInUserId))
    .leftJoin(actorUser, eq(actorUser.id, conversationLoopIn.loopedInById))
    .where(
      and(
        eq(conversationLoopIn.organizationId, organizationId),
        eq(conversationLoopIn.conversationId, conversationId),
      ),
    )
    .orderBy(conversationLoopIn.createdAt);
}

/**
 * Loop a teammate in (W-38): record the act with who did it, and add the
 * log line. Nobody is emailed — the record is the whole effect. An already
 * looped-in teammate is a no-op returning 'already'.
 */
export async function createLoopIn(
  db: AnyDb,
  input: {
    organizationId: string;
    conversationId: string;
    loopedInUserId: string;
    actorUserId: string;
  },
): Promise<'created' | 'already'> {
  // The loop-in row and its log line land together or not at all.
  const inserted = await db.transaction(async (tx) => {
    const rows = await tx
      .insert(conversationLoopIn)
      .values({
        id: randomUUID(),
        organizationId: input.organizationId,
        conversationId: input.conversationId,
        loopedInUserId: input.loopedInUserId,
        loopedInById: input.actorUserId,
        suggestedByAmi: false,
      })
      .onConflictDoNothing()
      .returning();
    if (rows.length === 0) {
      return undefined;
    }
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: input.conversationId,
      action: 'looped_in',
      // W-42: actorType is the kind of actor ('ami' or 'user'), never the
      // actor's id — the id rides actorUserId, where the log's join reads it.
      actorType: 'user',
      actorUserId: input.actorUserId,
    });
    return rows[0];
  });
  if (!inserted) {
    return 'already';
  }
  return 'created';
}

/** The whole thread, oldest first (W-16). */
export async function listMessages(
  db: AnyDb,
  organizationId: string,
  conversationId: string,
): Promise<(typeof message.$inferSelect)[]> {
  return db
    .select()
    .from(message)
    .where(
      and(eq(message.organizationId, organizationId), eq(message.conversationId, conversationId)),
    )
    .orderBy(message.createdAt);
}

/**
 * Move a conversation to another pigeonhole (W-18). Returns the updated row
 * so the caller can log it; undefined when the id is another workspace's.
 */
export async function moveConversation(
  db: AnyDb,
  input: {
    organizationId: string;
    conversationId: string;
    pigeonholeId: string;
    movedById: string;
  },
): Promise<typeof conversation.$inferSelect | undefined> {
  // The pigeonhole id comes from the client (W-18's move menu), so the target
  // is checked against the workspace: a foreign hole id moves nothing.
  const target = await getPigeonholeById(db, input.organizationId, input.pigeonholeId);
  if (!target) {
    return undefined;
  }
  // Update and log move together (W-42): one transaction, so a half-applied
  // move can never leave a conversation moved with no log line.
  return db.transaction(async (tx) => {
    const rows = await tx
      .update(conversation)
      .set({ pigeonholeId: input.pigeonholeId })
      .where(
        and(
          eq(conversation.organizationId, input.organizationId),
          eq(conversation.id, input.conversationId),
        ),
      )
      .returning();
    const moved = rows[0];
    if (!moved) {
      return undefined;
    }
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: moved.id,
      action: 'moved',
      actorType: 'user',
      actorUserId: input.movedById,
    });
    return moved;
  });
}

/** A pigeonhole by its case- and spacing-insensitive key (W-47, W-13). */
export async function getPigeonholeByNameKey(
  db: AnyDb,
  organizationId: string,
  nameKey: string,
): Promise<typeof pigeonhole.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(pigeonhole)
    .where(and(eq(pigeonhole.organizationId, organizationId), eq(pigeonhole.nameKey, nameKey)))
    .limit(1);
  return rows[0];
}

export async function getPigeonholeById(
  db: AnyDb,
  organizationId: string,
  pigeonholeId: string,
): Promise<typeof pigeonhole.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(pigeonhole)
    .where(and(eq(pigeonhole.organizationId, organizationId), eq(pigeonhole.id, pigeonholeId)))
    .limit(1);
  return rows[0];
}

/** Pigeonholes whose name matches the Find query (W-19). */
export async function findPigeonholesByName(
  db: AnyDb,
  organizationId: string,
  query: string,
): Promise<(typeof pigeonhole.$inferSelect)[]> {
  const pattern = `%${query}%`;
  return db
    .select()
    .from(pigeonhole)
    .where(
      and(eq(pigeonhole.organizationId, organizationId), sql`${pigeonhole.name} ilike ${pattern}`),
    )
    .orderBy(pigeonhole.sortOrder)
    .limit(10);
}

/** Snooze (W-17): the conversation leaves its queue until the time passes. */
export async function snoozeConversation(
  db: AnyDb,
  input: { organizationId: string; conversationId: string; until: Date; snoozedById: string },
): Promise<typeof conversation.$inferSelect | undefined> {
  return db.transaction(async (tx) => {
    const rows = await tx
      .update(conversation)
      .set({ snoozedUntil: input.until })
      .where(
        and(
          eq(conversation.organizationId, input.organizationId),
          eq(conversation.id, input.conversationId),
        ),
      )
      .returning();
    const snoozed = rows[0];
    if (!snoozed) {
      return undefined;
    }
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: snoozed.id,
      action: 'snoozed',
      actorType: 'user',
      actorUserId: input.snoozedById,
    });
    return snoozed;
  });
}

/** Unsnooze (W-17): the conversation returns to its queue at once. */
export async function unsnoozeConversation(
  db: AnyDb,
  input: { organizationId: string; conversationId: string; unsnoozedById: string },
): Promise<typeof conversation.$inferSelect | undefined> {
  return db.transaction(async (tx) => {
    const rows = await tx
      .update(conversation)
      .set({ snoozedUntil: null })
      .where(
        and(
          eq(conversation.organizationId, input.organizationId),
          eq(conversation.id, input.conversationId),
        ),
      )
      .returning();
    const unsnoozed = rows[0];
    if (!unsnoozed) {
      return undefined;
    }
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: unsnoozed.id,
      action: 'unsnoozed',
      actorType: 'user',
      actorUserId: input.unsnoozedById,
    });
    return unsnoozed;
  });
}

/** Mark done (W-17); the Done filter can reopen it. */
export async function markConversationDone(
  db: AnyDb,
  input: { organizationId: string; conversationId: string; doneById: string },
): Promise<typeof conversation.$inferSelect | undefined> {
  return db.transaction(async (tx) => {
    const rows = await tx
      .update(conversation)
      .set({ status: 'done', doneAt: new Date() })
      .where(
        and(
          eq(conversation.organizationId, input.organizationId),
          eq(conversation.id, input.conversationId),
        ),
      )
      .returning();
    const done = rows[0];
    if (!done) {
      return undefined;
    }
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: done.id,
      action: 'done',
      actorType: 'user',
      actorUserId: input.doneById,
    });
    return done;
  });
}

export async function reopenConversation(
  db: AnyDb,
  input: { organizationId: string; conversationId: string; reopenedById: string },
): Promise<typeof conversation.$inferSelect | undefined> {
  // W-42: every action a person takes on a conversation gets one line —
  // with the reopen, in one transaction.
  return db.transaction(async (tx) => {
    const rows = await tx
      .update(conversation)
      .set({ status: 'needs_you', doneAt: null, snoozedUntil: null })
      .where(
        and(
          eq(conversation.organizationId, input.organizationId),
          eq(conversation.id, input.conversationId),
        ),
      )
      .returning();
    const reopened = rows[0];
    if (!reopened) {
      return undefined;
    }
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: reopened.id,
      action: 'reopened',
      actorType: 'user',
      actorUserId: input.reopenedById,
    });
    return reopened;
  });
}

/** Assign a conversation to a person (W-16); the header chip names them. */
export async function assignConversation(
  db: AnyDb,
  input: {
    organizationId: string;
    conversationId: string;
    assignedToId: string;
    assignedById: string;
  },
): Promise<typeof conversation.$inferSelect | undefined> {
  // The assignee id comes from the client (W-16's assign menu), so the target
  // is checked against the workspace's members: a foreign user id assigns
  // nothing.
  const membership = await db
    .select({ id: member.id })
    .from(member)
    .where(
      and(eq(member.organizationId, input.organizationId), eq(member.userId, input.assignedToId)),
    )
    .limit(1);
  if (!membership[0]) {
    return undefined;
  }
  // W-42: every action a person takes on a conversation gets one line —
  // with the assignment, in one transaction.
  return db.transaction(async (tx) => {
    const rows = await tx
      .update(conversation)
      .set({ assignedToId: input.assignedToId })
      .where(
        and(
          eq(conversation.organizationId, input.organizationId),
          eq(conversation.id, input.conversationId),
        ),
      )
      .returning();
    const assigned = rows[0];
    if (!assigned) {
      return undefined;
    }
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: assigned.id,
      action: 'assigned',
      actorType: 'user',
      actorUserId: input.assignedById,
    });
    return assigned;
  });
}

/**
 * Unassign (CK-6): a mistaken assignment is not permanent — clearing the
 * assignee returns the conversation to Nobody, and the act is logged like
 * every other person action (W-42).
 */
export async function unassignConversation(
  db: AnyDb,
  input: { organizationId: string; conversationId: string; unassignedById: string },
): Promise<typeof conversation.$inferSelect | undefined> {
  return db.transaction(async (tx) => {
    const rows = await tx
      .update(conversation)
      .set({ assignedToId: null })
      .where(
        and(
          eq(conversation.organizationId, input.organizationId),
          eq(conversation.id, input.conversationId),
        ),
      )
      .returning();
    const unassigned = rows[0];
    if (!unassigned) {
      return undefined;
    }
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: unassigned.id,
      action: 'unassigned',
      actorType: 'user',
      actorUserId: input.unassignedById,
    });
    return unassigned;
  });
}

/**
 * Write Ami's sort result onto the conversation (W-19's other half, W-30).
 * The confidence and the second-choice hole ride with the sort; the activity
 * line is the caller's, so a person's move and Ami's sort stay distinct.
 */
export async function setConversationSort(
  db: AnyDb,
  input: {
    organizationId: string;
    conversationId: string;
    pigeonholeId: string;
    sortConfidence: number;
    sortAlternativeId?: string | null;
  },
): Promise<void> {
  await db
    .update(conversation)
    .set({
      pigeonholeId: input.pigeonholeId,
      sortConfidence: input.sortConfidence,
      sortAlternativeId: input.sortAlternativeId ?? null,
    })
    .where(
      and(
        eq(conversation.id, input.conversationId),
        eq(conversation.organizationId, input.organizationId),
      ),
    );
}

/**
 * Append one line to the activity log (W-42). There is deliberately no
 * update or delete here: the log is append only, and any UPDATE or DELETE
 * against it is a defect (W-42). The id is always generated
 * here — the schema has no DB-side defaults.
 */
export async function recordActivity(
  db: AnyDb,
  entry: Omit<NewActivityLogEntry, 'id'>,
): Promise<ActivityLogEntry> {
  const rows = await db
    .insert(activityLog)
    .values({ ...entry, id: randomUUID() })
    .returning();
  const inserted = rows[0];
  if (!inserted) {
    throw new Error('activity log insert returned no row');
  }
  return inserted;
}

/**
 * The conversation's log, newest first (W-41). Paged with the workspace
 * feed's one pattern: a read returns at most
 * `ACTIVITY_PAGE_SIZE` rows, the `cursor` marking where the next older
 * page starts — a long conversation's page can never render an unbounded
 * list. The workspace scope stays first: a foreign conversationId has no
 * rows of its own in this workspace's log, so the compound returns
 * nothing rather than another workspace's rows.
 */
export async function listActivity(
  db: AnyDb,
  organizationId: string,
  conversationId: string,
  cursor: ActivityCursor | null = null,
  limit = ACTIVITY_PAGE_SIZE,
): Promise<ActivityLogEntry[]> {
  return db
    .select()
    .from(activityLog)
    .where(
      and(
        eq(activityLog.organizationId, organizationId),
        eq(activityLog.conversationId, conversationId),
        cursor ? olderThanCursor(cursor) : undefined,
      ),
    )
    .orderBy(desc(activityLog.createdAt), desc(activityLog.id))
    .limit(limit);
}

/**
 * Whether a conversation's log holds one exact detail line, asked as an
 * existence query rather than a scan of the log's rows. The visitor
 * fallback's idempotency check needs the answer, not the rows — paging
 * capped the list reads, and an idempotency check that only saw the
 * newest page could send a second email.
 */
export async function hasLoggedDetail(
  db: AnyDb,
  organizationId: string,
  conversationId: string,
  detail: string,
): Promise<boolean> {
  const rows = await db
    .select({ one: sql`1` })
    .from(activityLog)
    .where(
      and(
        eq(activityLog.organizationId, organizationId),
        eq(activityLog.conversationId, conversationId),
        eq(activityLog.detail, detail),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/**
 * The conversation's newest routing act from the activity log — Ami's
 * 'sorted' or a person's 'moved', whichever is newer — with the mover's
 * name resolved when a person holds it. The header's sort chip credits
 * whoever placed the conversation last (the Dec 10 retest): Ami's
 * confidence must not stand as the last word after a person moves it.
 */
export async function getLatestRoutingAct(
  db: AnyDb,
  organizationId: string,
  conversationId: string,
): Promise<
  { action: string; actorType: string; movedByName: string | null; at: Date } | undefined
> {
  const rows = await db
    .select({
      action: activityLog.action,
      actorType: activityLog.actorType,
      movedByName: user.name,
      at: activityLog.createdAt,
    })
    .from(activityLog)
    .leftJoin(user, eq(activityLog.actorUserId, user.id))
    .where(
      and(
        eq(activityLog.organizationId, organizationId),
        eq(activityLog.conversationId, conversationId),
        inArray(activityLog.action, ['sorted', 'moved']),
      ),
    )
    .orderBy(desc(activityLog.createdAt))
    .limit(1);
  return rows[0];
}

/** Pigeonholes with their open counts, for the sidebar (W-12). */
export async function listPigeonholesWithCounts(
  db: AnyDb,
  organizationId: string,
): Promise<Array<{ hole: typeof pigeonhole.$inferSelect; open: number }>> {
  const holes = await db
    .select()
    .from(pigeonhole)
    .where(eq(pigeonhole.organizationId, organizationId))
    .orderBy(pigeonhole.sortOrder);
  return Promise.all(
    holes.map(async (hole) => ({ hole, open: await countQueue(db, organizationId, hole.id) })),
  );
}

/** Shooed never reaches the inbox; this reads the Shooed queue alone (W-13, W-48). */
export async function listShooed(
  db: AnyDb,
  organizationId: string,
  shooedPigeonholeId: string,
): Promise<(typeof conversation.$inferSelect)[]> {
  return listQueue(db, organizationId, shooedPigeonholeId);
}

/** The waiting-to-catch-up state (W-33): conversations Ami has not sorted. */
export async function listUnsorted(
  db: AnyDb,
  organizationId: string,
): Promise<(typeof conversation.$inferSelect)[]> {
  return db
    .select()
    .from(conversation)
    .where(
      and(eq(conversation.organizationId, organizationId), isNull(conversation.sortConfidence)),
    );
}

/**
 * The other catch-up candidates (W-33): conversations Ami sorted but never
 * drafted. A draft-leg model fault after the sort commits leaves the row
 * sorted, so listUnsorted never sees it again and the lost draft is silent
 * and permanent (observed on production 2026-12-10: sorted 95% into a
 * Send hole at 17:12, still draftless hours later). Candidates are the
 * conversations still waiting on Ami — a stored sort, Needs you, and no
 * draft row at all — and the sweep re-runs the same pipeline over them,
 * whose own guards refuse anything a person has taken over or answered.
 */
export async function listSortedWithoutDraft(
  db: AnyDb,
  organizationId: string,
): Promise<(typeof conversation.$inferSelect)[]> {
  return db
    .select()
    .from(conversation)
    .where(
      and(
        eq(conversation.organizationId, organizationId),
        isNotNull(conversation.sortConfidence),
        eq(conversation.status, 'needs_you'),
        notExists(
          db
            .select({ one: sql`1` })
            .from(amiDraft)
            .where(eq(amiDraft.conversationId, conversation.id)),
        ),
      ),
    );
}

/** Insert a conversation row (the visitor domain creates its own). */
export async function createConversation(
  db: AnyDb,
  values: typeof conversation.$inferInsert,
): Promise<typeof conversation.$inferSelect> {
  const rows = await db.insert(conversation).values(values).returning();
  const inserted = rows[0];
  if (!inserted) {
    throw new Error('conversation insert returned no row');
  }
  return inserted;
}

/**
 * Insert a message and bump the conversation's lastMessageAt, so queue
 * ordering and the "seconds ago" stamps follow it.
 */
export async function addMessage(
  db: AnyDb,
  values: typeof message.$inferInsert,
): Promise<typeof message.$inferSelect> {
  const rows = await db.insert(message).values(values).returning();
  const inserted = rows[0];
  if (!inserted) {
    throw new Error('message insert returned no row');
  }
  await db
    .update(conversation)
    .set({ lastMessageAt: inserted.createdAt })
    .where(eq(conversation.id, inserted.conversationId));
  return inserted;
}

/**
 * Mark the conversation taken over (W-27, audit A-5): the stamp arrival
 * intake and the catch-up cron read to stand Ami down — no re-sort, no
 * draft, no send — because a person owns the reply now. The write is
 * scoped to the workspace like every other conversation write.
 */
export async function markConversationTakenOver(
  db: AnyDb,
  input: {
    organizationId: string;
    conversationId: string;
    takenById: string;
    takenAt: Date;
  },
): Promise<void> {
  await db
    .update(conversation)
    .set({
      amiTakenOverAt: input.takenAt,
      amiTakenOverById: input.takenById,
    })
    .where(
      and(
        eq(conversation.organizationId, input.organizationId),
        eq(conversation.id, input.conversationId),
      ),
    );
}

/**
 * Move a conversation and set its state without logging activity — the
 * caller logs, so Ami-driven and visitor-driven moves record their own
 * actor. (moveConversation above logs a user move; this one does not.)
 */
export async function moveConversationState(
  db: AnyDb,
  input: {
    organizationId: string;
    conversationId: string;
    pigeonholeId?: string;
    status?: ConversationStatus;
    handoffReason?: string | null;
  },
): Promise<typeof conversation.$inferSelect | undefined> {
  const rows = await db
    .update(conversation)
    .set({
      pigeonholeId: input.pigeonholeId,
      status: input.status,
      handoffReason: input.handoffReason,
    })
    .where(
      and(
        eq(conversation.organizationId, input.organizationId),
        eq(conversation.id, input.conversationId),
      ),
    )
    .returning();
  return rows[0];
}

/** Close a conversation from the visitor side ("Thanks, that works"). */
export async function closeConversation(
  db: AnyDb,
  input: { organizationId: string; conversationId: string },
): Promise<typeof conversation.$inferSelect | undefined> {
  const rows = await db
    .update(conversation)
    .set({ status: 'done', doneAt: new Date() })
    .where(
      and(
        eq(conversation.organizationId, input.organizationId),
        eq(conversation.id, input.conversationId),
      ),
    )
    .returning();
  return rows[0];
}
