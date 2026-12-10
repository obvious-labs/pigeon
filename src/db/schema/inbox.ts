/**
 * The inbox domain: customers, conversations, pigeonholes, messages, Ami's
 * drafts and decisions, handoffs and the append-only activity log.
 * Status, channel and reason values are the ones the answer and handoff
 * prototypes render (W-15, W-28, W-34).
 */
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { type ConversationStatus, type DraftStatus } from '@/core/shared/enums';
import { organization, user } from './auth';

/** One connected-account fact the customer panel draws (W-16): "Stripe customer / 2 charges this month". */
export interface CustomerConnectedAccount {
  label: string;
  value: string;
}

/**
 * A customer is someone outside the workspace who writes in: Nell at
 * Fieldnote Studio, Viktor at Tidewater Partners (W-16: company, plan,
 * customer since, number of conversations).
 */
export const customer = pgTable(
  'customer',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    email: text('email'),
    company: text('company'),
    plan: text('plan'),
    seats: integer('seats'),
    customerSince: timestamp('customer_since', { withTimezone: true }),
    renewsOn: timestamp('renews_on', { withTimezone: true }),
    /** The last rating this customer gave a reply: "Great"; null when none yet. */
    lastRating: text('last_rating'),
    /** The connected-account facts the details panel draws (W-16), empty when none. */
    connectedAccounts: jsonb('connected_accounts')
      .$type<CustomerConnectedAccount[]>()
      .notNull()
      .default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('customer_org_idx').on(table.organizationId),
    uniqueIndex('customer_org_email_unique').on(table.organizationId, table.email),
  ],
);

/**
 * A pigeonhole. The eight built-ins exist from setup (W-8); W-47 adds more.
 * - autonomy: per-hole leash level (W-9, W-28)
 * - confidenceThreshold: below it Ami does not draft (W-30, percent 0-100)
 * - color: each hole has its own marker color (W-47)
 * The name is case- and spacing-insensitively unique per workspace (W-47).
 */
export const pigeonhole = pgTable(
  'pigeonhole',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    nameKey: text('name_key').notNull(),
    description: text('description').notNull().default(''),
    ownerId: text('owner_id').references(() => user.id, { onDelete: 'set null' }),
    /**
     * Where Ami's output goes when this hole is not owned by a member:
     * a member id, 'everyone', 'ami', or null for unassigned. Distinct
     * from ownerId so special destinations survive member deletion.
     */
    goesTo: text('goes_to'),
    autonomy: text('autonomy').notNull().default('draft_only'),
    /**
     * Tuned (CK-2 retest, Dec 2026): the level was deliberately changed in
     * Pigeonholes settings, so a setup release (first or replayed) never
     * rewrites it — even when the team chose the starting level again.
     * Rows from before the flag read false and keep the seed-default rule.
     */
    tuned: boolean('tuned').notNull().default(false),
    confidenceThreshold: integer('confidence_threshold').notNull().default(60),
    color: text('color').notNull().default('gray'),
    sortOrder: integer('sort_order').notNull().default(0),
    isBuiltIn: boolean('is_built_in').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('pigeonhole_org_name_key_unique').on(table.organizationId, table.nameKey),
  ],
);

/**
 * A conversation: one customer problem, across channels (C-3: replies join
 * the same conversation). Status is the chip set of W-15.
 */
export const conversation = pgTable(
  'conversation',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    pigeonholeId: text('pigeonhole_id')
      .notNull()
      .references(() => pigeonhole.id, { onDelete: 'restrict' }),
    customerId: text('customer_id')
      .notNull()
      .references(() => customer.id, { onDelete: 'restrict' }),
    subject: text('subject').notNull(),
    status: text('status').$type<ConversationStatus>().notNull().default('needs_you'),
    assignedToId: text('assigned_to_id').references(() => user.id, { onDelete: 'set null' }),
    /** Set while snoozed (W-17); the conversation leaves its queue until it passes. */
    snoozedUntil: timestamp('snoozed_until', { withTimezone: true }),
    /** "Sorted by Ami, 98% sure" (W-16); null when a person sorted it. */
    sortConfidence: integer('sort_confidence'),
    /** Set for Needs a human rows (W-34): contract_question | upset_twice | legal_and_security. */
    handoffReason: text('handoff_reason'),
    /**
     * Taken-over state (W-27, audit A-5): set when a person takes the reply
     * from Ami ("Take it from here"). From then on Ami stands down on this
     * conversation — arrival intake and the catch-up cron neither re-sort
     * it nor draft on it. The person owns the reply until they say otherwise.
     */
    amiTakenOverAt: timestamp('ami_taken_over_at', { withTimezone: true }),
    amiTakenOverById: text('ami_taken_over_by_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    /**
     * Chat-widget conversations only (C-6): the random token the visitor's
     * iframe holds in its own sessionStorage. The widget API gates every
     * visitor read and write on it, so a visitor reaches only their own
     * thread without an account.
     */
    visitorToken: text('visitor_token'),
    /**
     * Ami's second-choice pigeonhole at sort time (#inbox-low-confidence):
     * the other hole the low-confidence notice names ("It could be How-to
     * or Feature request"). Null when Ami named no alternative.
     */
    sortAlternativeId: text('sort_alternative_id').references(() => pigeonhole.id, {
      onDelete: 'set null',
    }),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true }).notNull().defaultNow(),
    doneAt: timestamp('done_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('conversation_org_pigeonhole_idx').on(table.organizationId, table.pigeonholeId),
    index('conversation_org_status_idx').on(table.organizationId, table.status),
    index('conversation_visitor_token_idx').on(table.visitorToken),
  ],
);

/**
 * One message in a thread. channel values are the "via ..." labels of W-16.
 * sentBy names who sent a reply: 'ami', a user id, or null for incoming.
 */
export const message = pgTable(
  'message',
  {
    id: text('id').primaryKey(),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => conversation.id, { onDelete: 'cascade' }),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    direction: text('direction').notNull(),
    channel: text('channel').notNull(),
    body: text('body').notNull(),
    sentByType: text('sent_by_type'),
    sentByUserId: text('sent_by_user_id').references(() => user.id, { onDelete: 'set null' }),
    /** The person who approved an Ami reply ("approved by Wren", W-24). */
    approvedByUserId: text('approved_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    externalThreadId: text('external_thread_id'),
    /**
     * The provider's message id — the identity of one inbound email, and
     * the intake idempotency key (C-1): the provider delivers at least
     * once, and a re-delivery of the same email carries the same id. The
     * unique index below makes the storage itself refuse a second row for
     * one message, even when two deliveries race. Null for rows stored
     * before the column existed (they dedupe on thread id + body, the
     * pre-identity rule) and for every channel but intake.
     */
    externalMessageId: text('external_message_id'),
    /**
     * The provider channel the message lives in, when the channel needs
     * naming on the way back (C-11): Slack's chat.postMessage takes the
     * channel id and the thread ts together, and a ts alone cannot be
     * resolved back to a channel — so Slack intake stores both. Null for
     * providers whose thread id is self-sufficient (Gmail) or that have no
     * external channel (the chat widget).
     */
    externalChannelId: text('external_channel_id'),
    /**
     * True on the holding line (W-3): the outgoing "a person will follow
     * up" note Ami leaves in the chat. The row is Ami's voice but not an
     * answer — the queue reads it as "Ami stepped back", never "Sent by
     * Ami" (AL-7), so scanning the list cannot mistake a handoff for a
     * send. Every real Ami send leaves it false.
     */
    isHoldingReply: boolean('is_holding_reply').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('message_conversation_idx').on(table.conversationId, table.createdAt),
    index('message_org_idx').on(table.organizationId),
    uniqueIndex('message_intake_identity_idx').on(
      table.organizationId,
      table.channel,
      table.direction,
      table.externalMessageId,
    ),
  ],
);

/**
 * Ami's draft on a conversation (W-22 to W-27, W-31). Exactly one active
 * draft per conversation; approving or unsending it is a state change, and
 * W-32's "sent once" is enforced with a partial unique index.
 */
export const amiDraft = pgTable(
  'ami_draft',
  {
    id: text('id').primaryKey(),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => conversation.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    /** Ami's refund offer in cents; null when the draft offers none (W-23). */
    refundAmountCents: integer('refund_amount_cents'),
    /** The 10-second undo window (W-24, W-25). */
    undoDeadline: timestamp('undo_deadline', { withTimezone: true }),
    /** draft | pending_send (inside the undo window) | sent | failed | set_aside (W-27). */
    status: text('status').$type<DraftStatus>().notNull().default('draft'),
    failureMessage: text('failure_message'),
    editedById: text('edited_by_id').references(() => user.id, { onDelete: 'set null' }),
    /**
     * Whose reply this pending record carries (W-27): 'ami' for Ami's own
     * drafts and 'user' for a person's composer reply waiting out its undo
     * window. One pending-send mechanism serves both.
     */
    senderType: text('sender_type').notNull().default('ami'),
    /**
     * The person who approved the send ("approved by Wren", W-24). Null
     * while the draft waits: a draft approved by nobody never sends (W-29).
     */
    approvedById: text('approved_by_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    /** The person ticked the refund line at approval (W-23, W-29). */
    refundApproved: boolean('refund_approved').notNull().default(false),
    /** The Stripe charge the refund reverses, when the draft offers one (W-22). */
    refundChargeId: text('refund_charge_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    sentAt: timestamp('sent_at', { withTimezone: true }),
  },
  (table) => [
    index('ami_draft_conversation_idx').on(table.conversationId, table.status),
    // W-32: a draft is sent once — enforced by the conditional writes, not
    // by an index here. approveDraft only moves a draft row from `draft`,
    // and markDraftSent only completes the dispatch whose claim stamp still
    // stands, so a second approval or a raced retry writes nothing. A
    // per-conversation unique index on sent drafts would be wrong: a
    // conversation's second reply (the person answers a visitor's
    // follow-up) is a new draft row and must dispatch like the first.
  ],
);

/**
 * What Ami checked before drafting (W-22): each fact links to its source.
 */
export const amiFact = pgTable(
  'ami_fact',
  {
    id: text('id').primaryKey(),
    draftId: text('draft_id')
      .notNull()
      .references(() => amiDraft.id, { onDelete: 'cascade' }),
    /** The connector that found it: stripe | notion | github | slack | gmail. */
    source: text('source').notNull(),
    text: text('text').notNull(),
    sourceUrl: text('source_url'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('ami_fact_draft_idx').on(table.draftId)],
);

/**
 * Ami's decision record: the autonomy read at the moment of an action
 * (W-28). One row per decision, never rewritten.
 */
export const amiDecision = pgTable(
  'ami_decision',
  {
    id: text('id').primaryKey(),
    draftId: text('draft_id')
      .notNull()
      .references(() => amiDraft.id, { onDelete: 'cascade' }),
    autonomy: text('autonomy').notNull(),
    confidence: integer('confidence').notNull(),
    actedOn: text('acted_on').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('ami_decision_draft_idx').on(table.draftId)],
);

/**
 * The handoff note Ami writes when it steps back (W-35, W-36): the rule,
 * the facts, worth knowing. One per conversation, revised in place.
 */
export const handoff = pgTable(
  'handoff',
  {
    id: text('id').primaryKey(),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => conversation.id, { onDelete: 'cascade' }),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    theRule: text('the_rule').notNull(),
    theFacts: text('the_facts').notNull(),
    worthKnowing: text('worth_knowing'),
    /** Holding reply Ami sent (W-35, C-4); null when it sent none. */
    holdingReplySentAt: timestamp('holding_reply_sent_at', { withTimezone: true }),
    holdingReplyBody: text('holding_reply_body'),
    /**
     * Ami's suggested teammate (W-38): the person the note points at
     * ("Marisol handled the last two-year deal"). The loop-in act lives in
     * conversation_loop_in; this only names the suggestion.
     */
    suggestedUserId: text('suggested_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('handoff_conversation_unique').on(table.conversationId)],
);

/**
 * Loop in a teammate (W-38): nobody is emailed; the log records it.
 */
export const conversationLoopIn = pgTable(
  'conversation_loop_in',
  {
    id: text('id').primaryKey(),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => conversation.id, { onDelete: 'cascade' }),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    loopedInUserId: text('looped_in_user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    /** The person who looped them in — the log line names them (W-38). */
    loopedInById: text('looped_in_by_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    suggestedByAmi: boolean('suggested_by_ami').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('conversation_loop_in_unique').on(table.conversationId, table.loopedInUserId),
  ],
);

/**
 * The activity log (W-42). Append only: every action Ami or a person takes
 * on a conversation adds one line saying who did it. Lines are never edited
 * or removed — treat any UPDATE or DELETE here as a defect (BUILD-NOTES).
 */
export const activityLog = pgTable(
  'activity_log',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    /**
     * The conversation the entry is about. Null for workspace-level
     * entries that belong to no single conversation (W-43's pause, W-46's
     * autonomy and pigeonhole edits, W-49's rename): the log is still one
     * append-only record of who did what.
     */
    conversationId: text('conversation_id').references(() => conversation.id, {
      onDelete: 'cascade',
    }),
    /** sorted | drafted | sent | approved | edited | undone | refunded | moved | assigned | handed_off | looped_in | flock_matched */
    action: text('action').notNull(),
    detail: text('detail'),
    /** 'ami' or the acting user's id. */
    actorType: text('actor_type').notNull(),
    actorUserId: text('actor_user_id').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('activity_log_conversation_idx').on(table.conversationId, table.createdAt),
    index('activity_log_org_idx').on(table.organizationId, table.createdAt),
  ],
);

// Build-notes rule: the activity log is append only. The data-access layer
// exposes an insert-only function and never an update or delete, and a db
// test pins that contract.
export type ActivityLogEntry = typeof activityLog.$inferSelect;
export type NewActivityLogEntry = typeof activityLog.$inferInsert;
