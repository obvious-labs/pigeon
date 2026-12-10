/**
 * The conversation detail of W-16: subject, pigeonhole chip, "Sorted by
 * Ami, 98% sure", assignee, the whole thread with each message's channel,
 * and the customer's details.
 */
import type { AnyDb } from '@/data-access/types';
import { RowNotFoundError } from '@/data-access/scoping';
import type { AutonomyLevel } from '@/core/ami/autonomy';
import { effectiveAutonomy } from '@/core/ami/autonomy';
import {
  countCustomerConversations,
  getConversation,
  getCustomer,
  getHandoffForConversation,
  getLatestRoutingAct,
  getPigeonholeById,
  getUserById,
  getLatestDraftForConversation,
  listCustomerEarlierConversations,
  listFactsForDraft,
  listLoopInsForConversation,
  listMessages,
  type CustomerEarlierConversation,
} from '@/data-access/inbox';
import { displayCustomerName } from './format';
import { realVisitorEmail } from '@/core/shared/visitor-identity';

/** One message of the thread, oldest first (W-16). @public — the thread views render these messages. */
export interface ThreadMessage {
  id: string;
  direction: string;
  /** The "via ..." channel: gmail | slack | chat (W-16). */
  channel: string;
  body: string;
  /** 'Ami', the sender's name, or null for an incoming message. */
  sentBy: string | null;
  /** The person who approved an Ami send, for the "approved by ..." context (W-24). */
  approvedBy: string | null;
  createdAt: Date;
  /** True for the conversation's own holding reply (#inbox-done-reopen). */
  holdingReply: boolean;
}

/**
 * The conversation's draft, in whichever state the send path left it
 * (W-23..W-27, W-31): the newest draft row, whatever its status, so the
 * conversation screen can render every answer state from one shape.
 */
/**
 * The conversation's newest draft in any state, with the send-machine
 * fields the conversation screen's answer area reads. Internal to the
 * detail module's shape; the UI reads it through ConversationDetail.
 */
interface DraftDetail {
  id: string;
  body: string;
  status: 'draft' | 'pending_send' | 'sending' | 'sent' | 'failed' | 'set_aside';
  /** 'ami' for a drafted reply, 'user' for a composer reply (W-27). */
  senderType: 'ami' | 'user';
  refundAmountCents: number | null;
  refundChargeId: string | null;
  /** The person's tick on the refund checkbox (W-23). */
  refundApproved: boolean;
  undoDeadline: Date | null;
  failureMessage: string | null;
  /** The approver's name, for the "approved by ..." context (W-24). */
  approvedBy: string | null;
}

/** The customer panel (W-16): company, plan, customer since, conversations. */
export interface CustomerSummary {
  id: string;
  name: string;
  email: string | null;
  /** The company name, for the "at Fieldnote Studio" byline and the panel. */
  company: string | null;
  plan: string | null;
  /** The plan's seat count, for the "Studio, 2 seats" plan line. */
  seats: number | null;
  /** The newest rating word, for the "Last rating" row ("Great", "None yet"). */
  lastRating: string | null;
  /** The connected-account facts the panel lists, in seed order. */
  connectedAccounts: { label: string; value: string }[];
  customerSince: Date | null;
  /** Every conversation this customer has with the workspace, any state. */
  conversationCount: number;
}

/**
 * Ami's handoff note (W-35, W-36, W-38): why it stepped back, what it
 * knows, and who it suggests. The loop-ins are the recorded acts of
 * looping a teammate in — nobody is emailed.
 */
interface HandoffDetail {
  /** The handoff's reason value ('contract_question', ...); chips words it. */
  reason: string | null;
  theRule: string;
  theFacts: string;
  worthKnowing: string | null;
  /** Ami's suggested teammate, for the "Loop in ..." act and the details row. */
  suggestedTeammate: { id: string; name: string } | null;
  loopIns: { id: string; loopedInName: string; actorName: string | null; at: Date }[];
}

export interface ConversationDetail {
  id: string;
  subject: string;
  status: string;
  pigeonhole: {
    id: string;
    name: string;
    color: string;
    /** The hole's autonomy level, for the draft header line and the pause (W-28). */
    autonomy: AutonomyLevel;
    /** Below this sort confidence Ami does not draft (W-25). */
    confidenceThreshold: number;
  };
  /** Ami's second-choice hole at sort time, for the low-confidence notice (W-25). */
  sortAlternativeName: string | null;
  /** Percent 0-100; null when a person sorted the conversation (W-16). */
  sortConfidence: number | null;
  /**
   * The conversation's newest routing act when a person holds it: the
   * mover's name for the header's "Moved by ..." chip (the Dec 10 retest).
   * Null when Ami's sort is the latest routing act, or no move exists —
   * then the sort confidence (or no chip) stays the last word.
   */
  lastPersonMove: { movedByName: string } | null;
  assignedTo: { id: string; name: string } | null;
  /** Set while snoozed (W-17); null once the snooze has passed. */
  snoozedUntil: Date | null;
  /** When Ami's holding reply went out; null when none was sent (W-34). */
  holdingReplySentAt: Date | null;
  /** Ami's handoff note; null when Ami never stepped back (W-36). */
  handoff: HandoffDetail | null;
  messages: ThreadMessage[];
  /** The conversation's newest draft, any state, or null when none (W-23). */
  draft: DraftDetail | null;
  /** What Ami checked on the latest draft, for the evidence card (W-22). */
  facts: { source: string; text: string; sourceUrl?: string }[];
  customer: CustomerSummary;
  /** The customer panel's Earlier rows: the customer's other conversations. */
  earlier: CustomerEarlierConversation[];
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
    throw new RowNotFoundError('customer', conversationRow.customerId);
  }

  const [
    assignee,
    messageRows,
    conversationCount,
    draftRow,
    handoffRow,
    loopInRows,
    earlier,
    routingAct,
  ] = await Promise.all([
    conversationRow.assignedToId
      ? getUserById(db, conversationRow.assignedToId)
      : Promise.resolve(undefined),
    listMessages(db, organizationId, conversationId),
    countCustomerConversations(db, organizationId, conversationRow.customerId),
    getLatestDraftForConversation(db, organizationId, conversationId),
    getHandoffForConversation(db, organizationId, conversationId),
    listLoopInsForConversation(db, organizationId, conversationId),
    listCustomerEarlierConversations(
      db,
      organizationId,
      conversationRow.customerId,
      conversationId,
    ),
    getLatestRoutingAct(db, organizationId, conversationId),
  ]);

  // The facts ride on the draft: no draft, no evidence card (W-22).
  const facts = draftRow
    ? await listFactsForDraft(db, { organizationId, draftId: draftRow.id })
    : [];

  // The holding reply lives on the handoff note (W-34, C-4), not the
  // conversation row: when Ami stepped back it stamped the moment there.
  const holdingReplySentAt = handoffRow?.holdingReplySentAt ?? null;

  // The suggested teammate's name rides the handoff row (W-38).
  const suggestedTeammateRow = handoffRow?.suggestedUserId
    ? ((await getUserById(db, handoffRow.suggestedUserId)) ?? undefined)
    : undefined;

  const messages: ThreadMessage[] = [];
  for (const row of messageRows) {
    let sentBy: string | null = null;
    if (row.sentByType === 'ami') {
      sentBy = 'Ami';
    } else if (row.sentByType === 'user' && row.sentByUserId) {
      const sender = await getUserById(db, row.sentByUserId);
      sentBy = sender?.name ?? null;
    }
    // The approver's name rides on the message for the "approved by ..."
    // context of an Ami send (W-24).
    const approvedBy = row.approvedByUserId
      ? ((await getUserById(db, row.approvedByUserId))?.name ?? null)
      : null;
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
      approvedBy,
      createdAt: row.createdAt,
      holdingReply,
    });
  }

  return {
    id: conversationRow.id,
    subject: conversationRow.subject,
    status: conversationRow.status,
    pigeonhole: {
      id: hole.id,
      name: hole.name,
      color: hole.color,
      // The identity resolver, not the raw stored level: a legacy Draft
      // only on a reserved hole must draw the reserved header words and
      // the composer pause (the Dec 10 production finding on #247).
      autonomy: effectiveAutonomy(hole.nameKey, hole.autonomy),
      confidenceThreshold: hole.confidenceThreshold,
    },
    sortAlternativeName: conversationRow.sortAlternativeId
      ? ((await getPigeonholeById(db, organizationId, conversationRow.sortAlternativeId))?.name ??
        null)
      : null,
    sortConfidence: conversationRow.sortConfidence,
    // "Moved by ..." only when the newest routing act is a person's move
    // (the Dec 10 retest): a newer Ami sort, or a mover whose user row is
    // gone, leaves the chip to Ami's sort confidence alone. The name rides
    // the activity log's user join; the deleted-user case keeps the old
    // honesty of no claim rather than a misattributed one.
    lastPersonMove:
      routingAct?.action === 'moved' && routingAct.actorType === 'user' && routingAct.movedByName
        ? { movedByName: routingAct.movedByName }
        : null,
    assignedTo: assignee ?? null,
    snoozedUntil: conversationRow.snoozedUntil,
    holdingReplySentAt: holdingReplySentAt,
    handoff: handoffRow
      ? {
          reason: conversationRow.handoffReason,
          theRule: handoffRow.theRule,
          theFacts: handoffRow.theFacts,
          worthKnowing: handoffRow.worthKnowing,
          suggestedTeammate: suggestedTeammateRow
            ? { id: suggestedTeammateRow.id, name: suggestedTeammateRow.name }
            : null,
          loopIns: loopInRows.map((loopIn) => ({
            id: loopIn.id,
            loopedInName: loopIn.loopedInName,
            actorName: loopIn.actorName,
            at: loopIn.at,
          })),
        }
      : null,
    messages,
    draft: draftRow
      ? {
          id: draftRow.id,
          body: draftRow.body,
          status: draftRow.status as
            'draft' | 'pending_send' | 'sending' | 'sent' | 'failed' | 'set_aside',
          senderType: draftRow.senderType === 'user' ? 'user' : 'ami',
          refundAmountCents: draftRow.refundAmountCents,
          refundChargeId: draftRow.refundChargeId,
          refundApproved: draftRow.refundApproved,
          undoDeadline: draftRow.undoDeadline,
          failureMessage: draftRow.failureMessage,
          approvedBy: draftRow.approvedById
            ? ((await getUserById(db, draftRow.approvedById))?.name ?? null)
            : null,
        }
      : null,
    facts: facts.map((fact) => ({
      source: fact.source,
      text: fact.text,
      ...(fact.sourceUrl ? { sourceUrl: fact.sourceUrl } : {}),
    })),
    customer: {
      id: customerRow.id,
      name: displayCustomerName(customerRow.name),
      // D-16: the synthetic visitor address (C-9's marker) is internal
      // plumbing — the panel shows the visitor's real saved email, or
      // nothing (the screen words 'No email yet').
      email: realVisitorEmail(customerRow.email),
      company: customerRow.company,
      plan: customerRow.plan,
      seats: customerRow.seats,
      lastRating: customerRow.lastRating,
      connectedAccounts: customerRow.connectedAccounts,
      customerSince: customerRow.customerSince,
      conversationCount,
    },
    earlier,
  };
}
