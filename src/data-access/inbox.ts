/**
 * Inbox data access: the queries the core layer calls. Every function takes
 * `organizationId` and filters on it — scope by construction, never by
 * remembering (AGENTS.md, W-63).
 */
import { and, desc, eq, gte, inArray, isNull, lt, lte, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { randomUUID } from 'node:crypto';

import {
  activityLog,
  amiDecision,
  amiDraft,
  amiFact,
  chatWidgetSite,
  connector,
  conversation,
  conversationLoopIn,
  customer,
  flock,
  flockMember,
  handoff,
  member,
  message,
  organization,
  pigeonhole,
  user,
} from '@/db/schema';
import type { ActivityLogEntry, NewActivityLogEntry } from '@/db/schema';
import type { ConnectorKind, ConversationStatus } from '@/core/shared/enums';
import type { AnyDb } from './types';

/** The user table joined twice for loop-ins: who was looped in, who acted. */
const loopedInUser = alias(user, 'looped_in_user');
const actorUser = alias(user, 'loop_in_actor');

/** Queue membership: not done, and not snoozed into the future (W-14, W-17). */
const inQueue = sql`(${conversation.status} <> 'done') and (
  ${conversation.snoozedUntil} is null or ${conversation.snoozedUntil} <= now()
)`;

/**
 * The workspace's conversation ids as a subquery. `ami_draft` carries no
 * organization column, so every draft read and write scopes through the
 * conversation it belongs to — scope by construction, never by remembering
 * (W-63).
 */
function conversationsInOrganization(db: AnyDb, organizationId: string) {
  return db
    .select({ id: conversation.id })
    .from(conversation)
    .where(eq(conversation.organizationId, organizationId));
}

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
 * Create a pending reply (W-23, W-27). Ami's drafts and a person's composer
 * reply share the one pending-send mechanism; senderType says whose. Any
 * earlier active draft on the conversation is set aside first, so exactly
 * one active draft exists (W-27).
 */
export async function createAmiDraft(
  db: AnyDb,
  input: {
    id?: string;
    organizationId: string;
    conversationId: string;
    body: string;
    refundAmountCents?: number;
    refundChargeId?: string;
    senderType?: 'ami' | 'user';
  },
): Promise<typeof amiDraft.$inferSelect> {
  // The set-aside sweep and the new draft commit together: exactly one
  // active draft (W-27) survives even if the insert fails.
  const inserted = await db.transaction(async (tx) => {
    await tx
      .update(amiDraft)
      .set({ status: 'set_aside' })
      .where(
        and(
          // The conversation id comes from the client (W-27's composer), so the
          // set-aside sweep may only touch drafts this workspace owns.
          inArray(amiDraft.conversationId, conversationsInOrganization(tx, input.organizationId)),
          eq(amiDraft.conversationId, input.conversationId),
          or(eq(amiDraft.status, 'draft'), eq(amiDraft.status, 'pending_send')),
        ),
      );
    const rows = await tx
      .insert(amiDraft)
      .values({
        id: input.id ?? randomUUID(),
        conversationId: input.conversationId,
        body: input.body,
        refundAmountCents: input.refundAmountCents,
        refundChargeId: input.refundChargeId,
        senderType: input.senderType ?? 'ami',
        status: 'draft',
      })
      .returning();
    const row = rows[0];
    if (!row) {
      throw new Error('draft insert returned no row');
    }
    return row;
  });
  return inserted;
}

/**
 * Approve a draft (W-24): it goes pending, holds through the 10-second undo
 * window, and only the dispatch claim (claimDueDraftForDispatch) actually
 * sends. One caller wins the claim; the loser gets undefined and shows
 * "That can't be done now" (W-32).
 */
export async function approveDraft(
  db: AnyDb,
  input: {
    organizationId: string;
    draftId: string;
    approvedById: string;
    refundApproved: boolean;
    undoDeadline: Date;
  },
): Promise<typeof amiDraft.$inferSelect | undefined> {
  // The approval and its log line commit together or not at all.
  return db.transaction(async (tx) => {
    const rows = await tx
      .update(amiDraft)
      .set({
        status: 'pending_send',
        undoDeadline: input.undoDeadline,
        approvedById: input.approvedById,
        refundApproved: input.refundApproved,
      })
      .where(
        and(
          eq(amiDraft.id, input.draftId),
          eq(amiDraft.status, 'draft'),
          // The draft table carries no organization column; scope through the
          // conversation's workspace so a foreign draft id does nothing.
          inArray(amiDraft.conversationId, conversationsInOrganization(tx, input.organizationId)),
        ),
      )
      .returning();
    const approved = rows[0];
    if (!approved) {
      return undefined;
    }
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: approved.conversationId,
      action: 'approved',
      actorType: 'user',
      actorUserId: input.approvedById,
    });
    return approved;
  });
}

/**
 * Undo inside the undo window (W-25): the draft is back as it was, and
 * nothing reaches the customer (W-24). After the window — or once the
 * dispatch claim has it — undo is refused.
 */
export async function undoDraftSend(
  db: AnyDb,
  input: { organizationId: string; draftId: string; undoneById: string },
): Promise<typeof amiDraft.$inferSelect | undefined> {
  const current = await db
    .select()
    .from(amiDraft)
    .where(
      and(
        eq(amiDraft.id, input.draftId),
        eq(amiDraft.status, 'pending_send'),
        // Undo acts on the caller's workspace's drafts only (W-63).
        inArray(amiDraft.conversationId, conversationsInOrganization(db, input.organizationId)),
      ),
    )
    .limit(1);
  const draft = current[0];
  if (!draft || !draft.undoDeadline || draft.undoDeadline <= new Date()) {
    return undefined;
  }
  // The undo and its log line commit together or not at all.
  return db.transaction(async (tx) => {
    const rows = await tx
      .update(amiDraft)
      .set({ status: 'draft', undoDeadline: null, approvedById: null, refundApproved: false })
      .where(
        and(
          eq(amiDraft.id, input.draftId),
          eq(amiDraft.status, 'pending_send'),
          inArray(amiDraft.conversationId, conversationsInOrganization(tx, input.organizationId)),
        ),
      )
      .returning();
    const undone = rows[0];
    if (!undone) {
      return undefined;
    }
    await recordActivity(tx, {
      organizationId: input.organizationId,
      conversationId: undone.conversationId,
      action: 'undone',
      actorType: 'user',
      actorUserId: input.undoneById,
    });
    return undone;
  });
}

/**
 * Claim a due pending reply for dispatch: the conditional update is the
 * send-once lock. Only the winner talks to the provider; the draft already
 * reads sent, and the loser (or a crashed dispatch) rolls it to failed
 * rather than sending twice (W-31).
 */
export async function claimDueDraftForDispatch(
  db: AnyDb,
  input: { draftId: string; now: Date },
): Promise<typeof amiDraft.$inferSelect | undefined> {
  const rows = await db
    .update(amiDraft)
    .set({ status: 'sending', sentAt: input.now })
    .where(
      and(
        eq(amiDraft.id, input.draftId),
        eq(amiDraft.status, 'pending_send'),
        lte(amiDraft.undoDeadline, input.now),
      ),
    )
    .returning();
  return rows[0];
}

/**
 * Mark a claimed draft sent once the provider accepted the reply. Only a
 * claimed ('sending') draft may complete, so the state can never go
 * backwards behind a second dispatcher's back.
 */
export async function markDraftSent(db: AnyDb, input: { draftId: string }): Promise<void> {
  await db
    .update(amiDraft)
    .set({ status: 'sent' })
    .where(and(eq(amiDraft.id, input.draftId), eq(amiDraft.status, 'sending')));
}

/** A provider refused the claimed send: roll the claim back to failed (W-31). */
export async function markDraftSendFailed(
  db: AnyDb,
  input: { draftId: string; failureMessage: string },
): Promise<typeof amiDraft.$inferSelect | undefined> {
  const rows = await db
    .update(amiDraft)
    .set({ status: 'failed', failureMessage: input.failureMessage })
    .where(and(eq(amiDraft.id, input.draftId), eq(amiDraft.status, 'sending')))
    .returning();
  return rows[0];
}

/**
 * How long a claimed send may stay in flight: the providers answer within
 * 10 seconds and what follows the answer is local writes, so a claim older
 * than this belongs to a dispatch that died.
 */
export const STALE_SEND_CLAIM_MS = 60_000;

/**
 * Roll dead claims to the failed state. The claim's own contract says a
 * crashed dispatch rolls its draft to failed rather than sending twice
 * (W-31); the crash cannot do it itself, so the next sweep does. Without
 * this the conversation reads "Sent" forever while nothing went out and
 * nothing will. The person keeps Try again, and the words say the send may
 * have gone out, because a crash after the provider answered is possible.
 */
export async function failStaleSendingDrafts(
  db: AnyDb,
  input: { now: Date; failureMessage: string },
): Promise<number> {
  const staleBefore = new Date(input.now.getTime() - STALE_SEND_CLAIM_MS);
  const rows = await db
    .update(amiDraft)
    .set({ status: 'failed', failureMessage: input.failureMessage })
    .where(and(eq(amiDraft.status, 'sending'), lt(amiDraft.sentAt, staleBefore)))
    .returning();
  return rows.length;
}

/** Ami steps back: the person owns the conversation (W-27). */
export async function setDraftAside(
  db: AnyDb,
  input: { organizationId: string; draftId: string },
): Promise<boolean> {
  const rows = await db
    .update(amiDraft)
    .set({ status: 'set_aside' })
    .where(
      and(
        eq(amiDraft.id, input.draftId),
        or(eq(amiDraft.status, 'draft'), eq(amiDraft.status, 'pending_send')),
        // The draft table carries no organization column; scope through the
        // conversation's workspace so a foreign draft id does nothing.
        inArray(amiDraft.conversationId, conversationsInOrganization(db, input.organizationId)),
      ),
    )
    .returning();
  return rows.length > 0;
}

/** A person edits Ami's draft before approving (W-26); the log says who. */
export async function editDraft(
  db: AnyDb,
  input: { organizationId: string; draftId: string; body: string; editedById: string },
): Promise<typeof amiDraft.$inferSelect | undefined> {
  const rows = await db
    .update(amiDraft)
    .set({ body: input.body, editedById: input.editedById })
    .where(
      and(
        eq(amiDraft.id, input.draftId),
        or(eq(amiDraft.status, 'draft'), eq(amiDraft.status, 'failed')),
        // The draft table carries no organization column; scope through the
        // conversation's workspace so a foreign draft id does nothing.
        inArray(amiDraft.conversationId, conversationsInOrganization(db, input.organizationId)),
      ),
    )
    .returning();
  return rows[0];
}

/**
 * Try again (W-31): a refused send re-enters the undo window. The approval
 * and refund tick from the first attempt stand.
 */
export async function retryDraftForSend(
  db: AnyDb,
  input: { organizationId: string; draftId: string; undoDeadline: Date },
): Promise<typeof amiDraft.$inferSelect | undefined> {
  const rows = await db
    .update(amiDraft)
    .set({ status: 'pending_send', undoDeadline: input.undoDeadline, failureMessage: null })
    .where(
      and(
        eq(amiDraft.id, input.draftId),
        eq(amiDraft.status, 'failed'),
        // The draft table carries no organization column; scope through the
        // conversation's workspace so a foreign draft id does nothing.
        inArray(amiDraft.conversationId, conversationsInOrganization(db, input.organizationId)),
      ),
    )
    .returning();
  return rows[0];
}

/**
 * At Send autonomy (W-28) Ami sends alone: the draft goes pending with its
 * undo window already passed, so the next dispatch claim sends it — no
 * approver, and refundApproved stays false (W-29: never without a person).
 */
export async function markDraftSendAlone(
  db: AnyDb,
  input: { organizationId: string; draftId: string; now: Date },
): Promise<typeof amiDraft.$inferSelect | undefined> {
  const rows = await db
    .update(amiDraft)
    .set({ status: 'pending_send', undoDeadline: input.now })
    .where(
      and(
        eq(amiDraft.id, input.draftId),
        eq(amiDraft.status, 'draft'),
        // The draft table carries no organization column; scope through the
        // conversation's workspace so a foreign draft id does nothing.
        inArray(amiDraft.conversationId, conversationsInOrganization(db, input.organizationId)),
      ),
    )
    .returning();
  return rows[0];
}

/** A draft the workspace owns, by id. */
export async function getDraftById(
  db: AnyDb,
  organizationId: string,
  draftId: string,
): Promise<typeof amiDraft.$inferSelect | undefined> {
  const rows = await db
    .select({ draft: amiDraft })
    .from(amiDraft)
    .innerJoin(conversation, eq(amiDraft.conversationId, conversation.id))
    .where(and(eq(amiDraft.id, draftId), eq(conversation.organizationId, organizationId)))
    .limit(1);
  return rows[0]?.draft;
}

/** The active draft on a conversation, if any (draft or pending_send). */
export async function getActiveDraft(
  db: AnyDb,
  input: { organizationId: string; conversationId: string },
): Promise<typeof amiDraft.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(amiDraft)
    .where(
      and(
        // The conversation id is client-supplied on the composer path (W-27);
        // scope through its workspace so a foreign id reads nothing.
        inArray(amiDraft.conversationId, conversationsInOrganization(db, input.organizationId)),
        eq(amiDraft.conversationId, input.conversationId),
        or(eq(amiDraft.status, 'draft'), eq(amiDraft.status, 'pending_send')),
      ),
    )
    .limit(1);
  return rows[0];
}

/**
 * The conversation's newest draft in any state — the screen's send-state
 * machine reads this: draft, pending_send, sent, failed, or set_aside
 * (the take-over state).
 */
export async function getLatestDraft(
  db: AnyDb,
  input: { organizationId: string; conversationId: string },
): Promise<typeof amiDraft.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(amiDraft)
    .where(
      and(
        // The conversation id is client-supplied on the composer path (W-27);
        // scope through its workspace so a foreign id reads nothing.
        inArray(amiDraft.conversationId, conversationsInOrganization(db, input.organizationId)),
        eq(amiDraft.conversationId, input.conversationId),
      ),
    )
    .orderBy(desc(amiDraft.createdAt), desc(amiDraft.id))
    .limit(1);
  return rows[0];
}

/**
 * The conversation's newest draft, whatever its state (W-23). Scoped through
 * the conversation's organization, because the draft table itself has no
 * organization column — unlike the unscoped getLatestDraft, which only the
 * Ami worker may call after resolving the conversation itself.
 */
export async function getLatestDraftForConversation(
  db: AnyDb,
  organizationId: string,
  conversationId: string,
): Promise<typeof amiDraft.$inferSelect | undefined> {
  const rows = await db
    .select({ draft: amiDraft })
    .from(amiDraft)
    .innerJoin(conversation, eq(amiDraft.conversationId, conversation.id))
    .where(
      and(
        eq(conversation.organizationId, organizationId),
        eq(amiDraft.conversationId, conversationId),
      ),
    )
    .orderBy(desc(amiDraft.createdAt), desc(amiDraft.id))
    .limit(1);
  return rows[0]?.draft;
}

/** The facts Ami checked for a draft (W-22). */
export async function listFactsForDraft(
  db: AnyDb,
  input: { organizationId: string; draftId: string },
): Promise<Array<typeof amiFact.$inferSelect>> {
  // The draft table carries no organization column; scope through the
  // conversation's workspace so a foreign draft id reads nothing (W-63).
  const draft = await getDraftById(db, input.organizationId, input.draftId);
  if (!draft) {
    return [];
  }
  return db.select().from(amiFact).where(eq(amiFact.draftId, draft.id)).orderBy(amiFact.createdAt);
}

/** Record the facts a lookup found, linked to the draft they ground (W-22). */
export async function createAmiFacts(
  db: AnyDb,
  facts: Array<{
    id?: string;
    draftId: string;
    source: string;
    text: string;
    sourceUrl?: string;
  }>,
): Promise<Array<typeof amiFact.$inferSelect>> {
  if (facts.length === 0) {
    return [];
  }
  return db
    .insert(amiFact)
    .values(
      facts.map((fact) => ({
        id: fact.id ?? randomUUID(),
        draftId: fact.draftId,
        source: fact.source,
        text: fact.text,
        sourceUrl: fact.sourceUrl,
      })),
    )
    .returning();
}

/** Ami's decision record: the autonomy and confidence at the moment it acted (W-28). */
export async function createAmiDecision(
  db: AnyDb,
  decision: {
    id?: string;
    draftId: string;
    autonomy: string;
    confidence: number;
    actedOn: string;
  },
): Promise<typeof amiDecision.$inferSelect> {
  const rows = await db
    .insert(amiDecision)
    .values({
      id: decision.id ?? randomUUID(),
      draftId: decision.draftId,
      autonomy: decision.autonomy,
      confidence: decision.confidence,
      actedOn: decision.actedOn,
    })
    .returning();
  const inserted = rows[0];
  if (!inserted) {
    throw new Error('decision insert returned no row');
  }
  return inserted;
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
 * Every pending reply whose undo window has passed, with the conversation
 * facts the dispatch needs. The catch-up cron and the flush-on-read sweep
 * walk this list (W-24, W-27).
 */
export async function listDuePendingDrafts(
  db: AnyDb,
  now: Date,
): Promise<
  Array<{
    draft: typeof amiDraft.$inferSelect;
    conversation: typeof conversation.$inferSelect;
  }>
> {
  const rows = await db
    .select({ draft: amiDraft, conversation: conversation })
    .from(amiDraft)
    .innerJoin(conversation, eq(amiDraft.conversationId, conversation.id))
    .where(and(eq(amiDraft.status, 'pending_send'), lte(amiDraft.undoDeadline, now)))
    .orderBy(amiDraft.undoDeadline);
  return rows;
}

/**
 * The channel and external thread id the conversation's first incoming
 * message carries — the route a reply goes back through (gmail threads,
 * Slack thread_ts). Chat conversations have no external thread; their
 * reply is the message row itself, which the widget polls for.
 */
export async function getFirstIncomingRoute(
  db: AnyDb,
  organizationId: string,
  conversationId: string,
): Promise<{
  channel: string;
  externalThreadId: string | null;
  externalChannelId: string | null;
}> {
  const rows = await db
    .select({
      channel: message.channel,
      externalThreadId: message.externalThreadId,
      externalChannelId: message.externalChannelId,
    })
    .from(message)
    .where(
      and(
        eq(message.conversationId, conversationId),
        eq(message.direction, 'incoming'),
        isNull(message.sentByType),
      ),
    )
    .orderBy(message.createdAt)
    .limit(1);
  const row = rows[0];
  if (!row) {
    return { channel: 'gmail', externalThreadId: null, externalChannelId: null };
  }
  return row;
}

/**
 * Append one line to the activity log (W-42). There is deliberately no
 * update or delete here: the log is append only, and any UPDATE or DELETE
 * against it is a defect (BUILD-NOTES, W-42). The id is always generated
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

/** The conversation's log, newest first (W-41). */
export async function listActivity(
  db: AnyDb,
  organizationId: string,
  conversationId: string,
): Promise<ActivityLogEntry[]> {
  return db
    .select()
    .from(activityLog)
    .where(
      and(
        eq(activityLog.organizationId, organizationId),
        eq(activityLog.conversationId, conversationId),
      ),
    )
    .orderBy(desc(activityLog.createdAt));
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

/**
 * Ami's active drafts — written or in the undo window — for the sidebar's Ami
 * count (W-12, W-63). The draft carries no org column, so the count joins the
 * conversation it belongs to; the join is what scopes it.
 */
export async function countActiveAmiDrafts(db: AnyDb, organizationId: string): Promise<number> {
  const rows = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(amiDraft)
    .innerJoin(conversation, eq(amiDraft.conversationId, conversation.id))
    .where(
      and(
        eq(conversation.organizationId, organizationId),
        inArray(amiDraft.status, ['draft', 'pending_send']),
      ),
    );
  return rows[0]?.n ?? 0;
}

/** Replies Ami sent by itself since `since` — the Ami status line's day count (W-63). */
export async function countAmiSentSince(
  db: AnyDb,
  organizationId: string,
  since: Date,
): Promise<number> {
  const rows = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(message)
    .where(
      and(
        eq(message.organizationId, organizationId),
        eq(message.sentByType, 'ami'),
        // "Answered alone" excludes a person-approved send: that reply is
        // the person's answer Ami wrote (W-41's stat semantics).
        sql`${message.approvedByUserId} is null`,
        gte(message.createdAt, since),
      ),
    );
  return rows[0]?.n ?? 0;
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
 * The workspaces the catch-up cron (W-33) must sweep: every organization
 * holding at least one conversation Ami has not sorted. Only ids — the
 * per-workspace pipeline re-reads what it needs.
 */
export async function listOrganizationsWithUnsorted(db: AnyDb): Promise<string[]> {
  const rows = await db
    .selectDistinct({ organizationId: conversation.organizationId })
    .from(conversation)
    .where(isNull(conversation.sortConfidence));
  return rows.map((row) => row.organizationId);
}

/**
 * The chat widget's visitor rows (C-6): find or create the anonymous customer
 * behind a visitor token, and find a conversation by that token. Both are
 * inserts and reads only — the rest of the conversation lifecycle stays in
 * the shared functions above.
 */

export async function upsertVisitorCustomer(
  db: AnyDb,
  organizationId: string,
  visitorToken: string,
): Promise<typeof customer.$inferSelect> {
  // The synthetic email is the upsert key: unique per token, so the same
  // visitor always resolves to one customer row (Postgres does not treat
  // NULL emails as duplicates). attachVisitorEmail replaces it when the
  // visitor gives a real address.
  const syntheticEmail = `chat-visitor-${visitorToken}@chat.pigeon.invalid`;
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

/** The workspace row, undefined when the id is another workspace's. */
export async function getOrganization(db: AnyDb, organizationId: string) {
  const rows = await db
    .select()
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  return rows[0];
}

/** The workspace id a signed-in user belongs to, undefined when they do not. */
export async function getOrganizationIdByUser(
  db: AnyDb,
  userId: string,
): Promise<string | undefined> {
  const rows = await db
    .select({ organizationId: member.organizationId })
    .from(member)
    .where(eq(member.userId, userId))
    .limit(1);
  return rows[0]?.organizationId;
}

/** A connector of one kind in the workspace, undefined when it is not connected. */
export async function getConnectorByKind(
  db: AnyDb,
  organizationId: string,
  kind: ConnectorKind,
): Promise<typeof connector.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(connector)
    .where(and(eq(connector.organizationId, organizationId), eq(connector.kind, kind)))
    .limit(1);
  return rows[0];
}

/**
 * The connector carrying a snippet key (C-10): the key names the workspace,
 * so the widget API resolves it without knowing the workspace ahead.
 */
export async function getConnectorByWidgetKey(
  db: AnyDb,
  widgetKey: string,
): Promise<typeof connector.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(connector)
    .where(and(eq(connector.kind, 'chat_widget'), eq(connector.widgetKey, widgetKey)))
    .limit(1);
  return rows[0];
}

/** The membership row for a user's job title, undefined outside the workspace. */
export async function getMemberByUser(
  db: AnyDb,
  organizationId: string,
  userId: string,
): Promise<typeof member.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(member)
    .where(and(eq(member.organizationId, organizationId), eq(member.userId, userId)))
    .limit(1);
  return rows[0];
}

/** The sites allowed to show the chat for one connector (C-10). */
export async function listAllowedWidgetSites(db: AnyDb, connectorId: string): Promise<string[]> {
  const rows = await db
    .select({ origin: chatWidgetSite.origin })
    .from(chatWidgetSite)
    .where(eq(chatWidgetSite.connectorId, connectorId));
  return rows.map((row) => row.origin);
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
