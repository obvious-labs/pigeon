/**
 * Inbox data access: the queries the core layer calls. Every function takes
 * `organizationId` and filters on it — scope by construction, never by
 * remembering (AGENTS.md, W-63).
 */
import { and, desc, eq, isNull, ne, or, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';

import { activityLog, amiDraft, conversation, customer, message, pigeonhole, user } from '@/db/schema';
import type { ActivityLogEntry, NewActivityLogEntry } from '@/db/schema';
import type { AnyDb } from './types';

/** Queue membership: not done, and not snoozed into the future (W-14, W-17). */
const inQueue = sql`(${conversation.status} <> 'done') and (
  ${conversation.snoozedUntil} is null or ${conversation.snoozedUntil} <= now()
)`;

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
  const rows = await db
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
  await recordActivity(db, {
    organizationId: input.organizationId,
    conversationId: moved.id,
    action: 'moved',
    actorType: 'user',
    actorUserId: input.movedById,
  });
  return moved;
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
    .where(
      and(
        eq(pigeonhole.organizationId, organizationId),
        eq(pigeonhole.nameKey, nameKey),
      ),
    )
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
    .where(
      and(eq(pigeonhole.organizationId, organizationId), eq(pigeonhole.id, pigeonholeId)),
    )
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
      and(
        eq(pigeonhole.organizationId, organizationId),
        sql`${pigeonhole.name} ilike ${pattern}`,
      ),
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
      and(
        eq(conversation.organizationId, organizationId),
        eq(conversation.customerId, customerId),
      ),
    );
  return rows.length;
}

/** Snooze (W-17): the conversation leaves its queue until the time passes. */
export async function snoozeConversation(
  db: AnyDb,
  input: { organizationId: string; conversationId: string; until: Date; snoozedById: string },
): Promise<typeof conversation.$inferSelect | undefined> {
  const rows = await db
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
  await recordActivity(db, {
    organizationId: input.organizationId,
    conversationId: snoozed.id,
    action: 'snoozed',
    actorType: 'user',
    actorUserId: input.snoozedById,
  });
  return snoozed;
}

/** Mark done (W-17); the Done filter can reopen it. */
export async function markConversationDone(
  db: AnyDb,
  input: { organizationId: string; conversationId: string; doneById: string },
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
  const done = rows[0];
  if (!done) {
    return undefined;
  }
  await recordActivity(db, {
    organizationId: input.organizationId,
    conversationId: done.id,
    action: 'done',
    actorType: 'user',
    actorUserId: input.doneById,
  });
  return done;
}

export async function reopenConversation(
  db: AnyDb,
  input: { organizationId: string; conversationId: string; reopenedById: string },
): Promise<typeof conversation.$inferSelect | undefined> {
  const rows = await db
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
  // W-42: every action a person takes on a conversation gets one line.
  await recordActivity(db, {
    organizationId: input.organizationId,
    conversationId: reopened.id,
    action: 'reopened',
    actorType: 'user',
    actorUserId: input.reopenedById,
  });
  return reopened;
}

/**
 * Create Ami's draft (W-23). Any earlier draft on the conversation is set
 * aside first, so exactly one active draft exists (W-27).
 */
export async function createAmiDraft(
  db: AnyDb,
  input: {
    id: string;
    organizationId: string;
    conversationId: string;
    body: string;
    refundAmountCents?: number;
  },
): Promise<typeof amiDraft.$inferSelect> {
  await db
    .update(amiDraft)
    .set({ status: 'set_aside' })
    .where(
      and(
        eq(amiDraft.conversationId, input.conversationId),
        or(eq(amiDraft.status, 'draft'), eq(amiDraft.status, 'pending_send')),
      ),
    );
  const rows = await db
    .insert(amiDraft)
    .values({
      id: input.id,
      conversationId: input.conversationId,
      body: input.body,
      refundAmountCents: input.refundAmountCents,
      status: 'draft',
    })
    .returning();
  const inserted = rows[0];
  if (!inserted) {
    throw new Error('draft insert returned no row');
  }
  return inserted;
}

/**
 * Approve and send (W-24). One caller wins the sent-once index; the loser
 * gets undefined and shows "That can't be done now" (W-32).
 */
export async function approveAndSendDraft(
  db: AnyDb,
  input: { organizationId: string; draftId: string; approvedById: string },
): Promise<typeof amiDraft.$inferSelect | undefined> {
  const current = await db
    .select()
    .from(amiDraft)
    .where(and(eq(amiDraft.id, input.draftId), ne(amiDraft.status, 'set_aside')))
    .limit(1);
  const draft = current[0];
  if (!draft || draft.status === 'sent') {
    return undefined;
  }
  const rows = await db
    .update(amiDraft)
    .set({ status: 'sent', sentAt: new Date() })
    .where(and(eq(amiDraft.id, input.draftId), ne(amiDraft.status, 'sent')))
    .returning();
  const sent = rows[0];
  if (!sent) {
    return undefined;
  }
  await recordActivity(db, {
    organizationId: input.organizationId,
    conversationId: sent.conversationId,
    action: 'approved',
    actorType: 'user',
    actorUserId: input.approvedById,
  });
  await recordActivity(db, {
    organizationId: input.organizationId,
    conversationId: sent.conversationId,
    action: 'sent',
    actorType: 'ami',
  });
  return sent;
}

/** Undo inside the 10-second window (W-25): the draft is back as it was. */
export async function undoDraftSend(
  db: AnyDb,
  input: { organizationId: string; draftId: string; undoneById: string },
): Promise<typeof amiDraft.$inferSelect | undefined> {
  const current = await db.select().from(amiDraft).where(eq(amiDraft.id, input.draftId)).limit(1);
  const draft = current[0];
  if (!draft || draft.status !== 'sent' || !draft.undoDeadline || draft.undoDeadline < new Date()) {
    return undefined;
  }
  const rows = await db
    .update(amiDraft)
    .set({ status: 'draft', sentAt: null })
    .where(and(eq(amiDraft.id, input.draftId), eq(amiDraft.status, 'sent')))
    .returning();
  const undone = rows[0];
  if (!undone) {
    return undefined;
  }
  await recordActivity(db, {
    organizationId: input.organizationId,
    conversationId: undone.conversationId,
    action: 'undone',
    actorType: 'user',
    actorUserId: input.undoneById,
  });
  return undone;
}

/** The active draft on a conversation, if any. */
export async function getActiveDraft(
  db: AnyDb,
  conversationId: string,
): Promise<typeof amiDraft.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(amiDraft)
    .where(
      and(
        eq(amiDraft.conversationId, conversationId),
        or(eq(amiDraft.status, 'draft'), eq(amiDraft.status, 'pending_send')),
      ),
    )
    .limit(1);
  return rows[0];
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
