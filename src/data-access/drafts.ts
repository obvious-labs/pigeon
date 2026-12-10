/**
 * Draft data access: Ami's pending replies and their send state machine
 * (W-22 to W-31) — create, approve, undo, dispatch claim, retry, and the
 * facts and decisions recorded beside them. Split out of inbox.ts per the
 * audit's oversized-modules table; every function keeps its signature.
 * `ami_draft` carries no organization column, so every read and write
 * scopes through the conversation it belongs to — scope by construction,
 * never by remembering (W-63).
 */
import {
  and,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  notExists,
  or,
  sql,
} from 'drizzle-orm';
import { randomUUID } from 'node:crypto';

import { draftConversationJoin } from './scoping';
import { recordActivity } from './conversations';

import { amiDecision, amiDraft, amiFact, conversation, handoff, message } from '@/db/schema';
import type { AnyDb } from './types';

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
 * Mark a claimed draft sent once the provider accepted the reply. Only the
 * dispatch whose claim stamp still stands may complete: the sentAt match
 * is the claim's identity (A-16) — after a Try again takes a fresh claim,
 * the late first dispatch matches nothing and must not write the thread.
 * Returns whether this caller still held the claim.
 */
export async function markDraftSent(
  db: AnyDb,
  input: { draftId: string; claimedAt: Date },
): Promise<boolean> {
  const rows = await db
    .update(amiDraft)
    .set({ status: 'sent' })
    .where(
      and(
        eq(amiDraft.id, input.draftId),
        eq(amiDraft.status, 'sending'),
        eq(amiDraft.sentAt, input.claimedAt),
      ),
    )
    .returning();
  return rows.length > 0;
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
 * The refund executed (D-2): its charge is spent, so the draft stops
 * carrying it — a Try again after a later send failure retries the send
 * only and cannot refund twice. The approval and amount stay: the sent
 * card's refund notice reads them, and the activity log carries the
 * refund's own record.
 */
export async function markDraftRefunded(db: AnyDb, input: { draftId: string }): Promise<void> {
  await db.update(amiDraft).set({ refundChargeId: null }).where(eq(amiDraft.id, input.draftId));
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

/** Ami steps back: the person owns the conversation (W-27). A failed draft
 * steps aside too (the Dec 10 dogfood walk, defect 1): a person taking over a failed send must
 * get the control's promised outcome — the draft set aside, a fresh composer
 * — never a silent success with nothing changed. */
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
        or(
          eq(amiDraft.status, 'draft'),
          eq(amiDraft.status, 'pending_send'),
          eq(amiDraft.status, 'failed'),
        ),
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
 *
 * A-16: the failed state is not proof the first dispatch is dead — the
 * stale-claim sweep marks a send failed after STALE_SEND_CLAIM_MS, but a
 * slow provider can still complete after that stamp. The double-send is
 * prevented at the completion, not here: markDraftSent only completes the
 * dispatch whose claim stamp still stands (see markDraftSent), so a retry
 * that takes a fresh claim makes the late first dispatch a lost_claim
 * that writes nothing. Try again therefore stays available exactly as
 * W-31 draws it.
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

/**
 * Consume the approve-able copy of a reply that just went out another way.
 * The chat's send-alone path posts the message straight to the thread
 * without a draft row, so a pending draft carrying the same words — drafted
 * earlier under a lower autonomy, or by Ask Ami — would stay behind with
 * its Approve-and-send control: one approval away from sending the sentence
 * a second time (the Dec 10 production finding). Those
 * identical drafts read sent, stamped with the send's own time, so the
 * composer shows the sent state and the row stops reading "Ami drafted".
 * Drafts with different words stay pending — a person may still choose to
 * send what they have seen and edited. Scoped through the conversation's
 * workspace (`ami_draft` carries no organization column, W-63); exact-body
 * equality, because both edges run the same typographic pass (Q-5, Q-10).
 */
export async function markIdenticalDraftsSent(
  db: AnyDb,
  input: { organizationId: string; conversationId: string; body: string; sentAt: Date },
): Promise<number> {
  const rows = await db
    .update(amiDraft)
    .set({ status: 'sent', sentAt: input.sentAt })
    .where(
      and(
        eq(amiDraft.conversationId, input.conversationId),
        // The conversation id is resolved server-side here, but the sweep
        // still only touches drafts this workspace owns (W-63).
        inArray(amiDraft.conversationId, conversationsInOrganization(db, input.organizationId)),
        or(eq(amiDraft.status, 'draft'), eq(amiDraft.status, 'pending_send')),
        eq(amiDraft.body, input.body),
      ),
    )
    .returning();
  return rows.length;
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
    .innerJoin(conversation, draftConversationJoin)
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
    .innerJoin(conversation, draftConversationJoin)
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
    .innerJoin(conversation, draftConversationJoin)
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
    // A-12: a conversation with no incoming message is the empty
    // Talk-to-a-person handoff (visitor.ts creates the thread before the
    // visitor writes anything) — its reply is the chat message row the
    // widget polls for. The old gmail default refused it with "No Gmail
    // thread to reply in." Every intake path writes its incoming message
    // with the conversation, so no-incoming can only be chat-origin.
    return { channel: 'chat', externalThreadId: null, externalChannelId: null };
  }
  return row;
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
    .innerJoin(conversation, draftConversationJoin)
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
        gte(message.createdAt, since),
      ),
    );
  return rows[0]?.n ?? 0;
}

/**
 * The workspaces the catch-up cron (W-33) must sweep: every organization
 * holding at least one conversation waiting on Ami — either not yet sorted
 * (the original W-33 half) or sorted but never drafted (a draft-leg model
 * fault left the row sorted, and without this the lost draft stays silent
 * and permanent). Only ids — the per-workspace pipeline re-reads what it
 * needs.
 */
export async function listOrganizationsWithCatchupWork(db: AnyDb): Promise<string[]> {
  const unsortedRows = await db
    .selectDistinct({ organizationId: conversation.organizationId })
    .from(conversation)
    .where(isNull(conversation.sortConfidence));
  const undraftedRows = await db
    .selectDistinct({ organizationId: conversation.organizationId })
    .from(conversation)
    .where(
      and(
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
  return [...new Set([...unsortedRows, ...undraftedRows].map((row) => row.organizationId))];
}

/**
 * The chat widget's visitor rows (C-6): find or create the anonymous customer
 * behind a visitor token, and find a conversation by that token. Both are
 * inserts and reads only — the rest of the conversation lifecycle stays in
 * the shared functions above.
 */
