/**
 * The conversation detail of W-16: subject, pigeonhole chip, "Sorted by
 * Ami, 98% sure", assignee, the whole thread with each message's channel,
 * and the customer's details.
 */
import type { AnyDb } from '@/data-access/types';
import {
  countCustomerConversations,
  getActiveDraft,
  getConversation,
  getCustomer,
  getHandoffForConversation,
  getPigeonholeById,
  getUserById,
  listMessages,
} from '@/data-access/inbox';

/** One message of the thread, oldest first (W-16). @public — the thread views render these messages. */
export interface ThreadMessage {
  id: string;
  direction: string;
  /** The "via ..." channel: gmail | slack | chat (W-16). */
  channel: string;
  body: string;
  /** 'Ami', the sender's name, or null for an incoming message. */
  sentBy: string | null;
  createdAt: Date;
  /** True for the conversation's own holding reply (#inbox-done-reopen). */
  holdingReply: boolean;
}

/** The customer panel (W-16): company, plan, customer since, conversations. */
export interface CustomerSummary {
  id: string;
  name: string;
  email: string | null;
  company: string | null;
  plan: string | null;
  customerSince: Date | null;
  /** Every conversation this customer has with the workspace, any state. */
  conversationCount: number;
}

export interface ConversationDetail {
  id: string;
  subject: string;
  status: string;
  pigeonhole: { id: string; name: string; color: string };
  /** Percent 0-100; null when a person sorted the conversation (W-16). */
  sortConfidence: number | null;
  assignedTo: { id: string; name: string } | null;
  /** Set while snoozed (W-17); null once the snooze has passed. */
  snoozedUntil: Date | null;
  /** When Ami's holding reply went out; null when none was sent (W-34). */
  holdingReplySentAt: Date | null;
  messages: ThreadMessage[];
  /** The one active Ami draft on the conversation, read-only (W-16). */
  draft: { body: string } | null;
  customer: CustomerSummary;
}

/** A missing intermediate row makes the whole detail undefined. */
export async function getConversationDetail(
  db: AnyDb,
  organizationId: string,
  conversationId: string,
): Promise<ConversationDetail | undefined> {
  const conversationRow = await getConversation(db, organizationId, conversationId);
  if (!conversationRow) {
    return undefined;
  }
  const hole = await getPigeonholeById(db, organizationId, conversationRow.pigeonholeId);
  if (!hole) {
    throw new Error(`conversation ${conversationId} names a missing pigeonhole`);
  }
  const customerRow = await getCustomer(db, organizationId, conversationRow.customerId);
  if (!customerRow) {
    throw new Error(`conversation ${conversationId} names a missing customer`);
  }

  const [assignee, messageRows, conversationCount, draft, handoffRow] = await Promise.all([
    conversationRow.assignedToId
      ? getUserById(db, conversationRow.assignedToId)
      : Promise.resolve(undefined),
    listMessages(db, organizationId, conversationId),
    countCustomerConversations(db, organizationId, conversationRow.customerId),
    getActiveDraft(db, conversationId),
    getHandoffForConversation(db, organizationId, conversationId),
  ]);

  // The holding reply lives on the handoff note (W-34, C-4), not the
  // conversation row: when Ami stepped back it stamped the moment there.
  const holdingReplySentAt = handoffRow?.holdingReplySentAt ?? null;

  const messages: ThreadMessage[] = [];
  for (const row of messageRows) {
    let sentBy: string | null = null;
    if (row.sentByType === 'ami') {
      sentBy = 'Ami';
    } else if (row.sentByType === 'user' && row.sentByUserId) {
      const sender = await getUserById(db, row.sentByUserId);
      sentBy = sender?.name ?? null;
    }
    // The holding reply is Ami's outgoing message stamped at the
    // handoff's holdingReplySentAt (the seed pairs the two).
    const holdingReply =
      row.sentByType === 'ami' &&
      holdingReplySentAt !== null &&
      row.createdAt.getTime() === holdingReplySentAt.getTime();
    messages.push({
      id: row.id,
      direction: row.direction,
      channel: row.channel,
      body: row.body,
      sentBy,
      createdAt: row.createdAt,
      holdingReply,
    });
  }

  return {
    id: conversationRow.id,
    subject: conversationRow.subject,
    status: conversationRow.status,
    pigeonhole: { id: hole.id, name: hole.name, color: hole.color },
    sortConfidence: conversationRow.sortConfidence,
    assignedTo: assignee ?? null,
    snoozedUntil: conversationRow.snoozedUntil,
    holdingReplySentAt: holdingReplySentAt,
    messages,
    draft: draft ? { body: draft.body } : null,
    customer: {
      id: customerRow.id,
      name: customerRow.name,
      email: customerRow.email,
      company: customerRow.company,
      plan: customerRow.plan,
      customerSince: customerRow.customerSince,
      conversationCount,
    },
  };
}
