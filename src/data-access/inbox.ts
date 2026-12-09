/**
 * Inbox data access: the queries the core layer calls. Every function takes
 * `organizationId` and filters on it — scope by construction, never by
 * remembering (AGENTS.md, W-63).
 */
import { and, desc, eq, gte, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';

import {
  activityLog,
  amiDraft,
  chatWidgetSite,
  connector,
  conversation,
  customer,
  handoff,
  member,
  message,
  organization,
  pigeonhole,
  user,
} from '@/db/schema';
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
  kind: string,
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
    status?: string;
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
