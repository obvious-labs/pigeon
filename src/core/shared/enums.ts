/**
 * The closed word sets the schema columns hold, as const tuples (OD4-12):
 * each column's $type and every consumer derive their union from the one
 * tuple, so a new value is a one-line change the compiler checks everywhere.
 * Layer-neutral by design — db, core and integrations may all import from
 * here (see AGENTS.md "Where things go").
 */

/** The billing plans (decision 0006): W-64's four tiers. */
export const PLAN_IDS = ['fledgling', 'flock_trial', 'flock', 'airforce'] as const;
export type PlanId = (typeof PLAN_IDS)[number];

/** The connectors (W-50). */
export const CONNECTOR_KINDS = [
  'gmail',
  'slack',
  'chat_widget',
  'stripe',
  'notion',
  'github',
] as const;
export type ConnectorKind = (typeof CONNECTOR_KINDS)[number];

/** A conversation's queue state (W-15): snoozed is computed from snoozedUntil at read time. */
export const CONVERSATION_STATUSES = [
  'needs_you',
  'waiting_on_customer',
  'set_aside',
  'done',
] as const;
export type ConversationStatus = (typeof CONVERSATION_STATUSES)[number];

/** Ami's draft on a conversation (W-22 to W-27, W-31). */
export const DRAFT_STATUSES = [
  'draft',
  'pending_send',
  'sending',
  'sent',
  'failed',
  'set_aside',
] as const;
export type DraftStatus = (typeof DRAFT_STATUSES)[number];

/** An invoice's status, Stripe's set (W-73). */
export const INVOICE_STATUSES = ['paid', 'open', 'void', 'uncollectible'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

/** A flock's lifecycle (K-1): in the air, landed, or dismissed. */
export const FLOCK_STATUSES = ['in_the_air', 'landed', 'dismissed'] as const;
export type FlockStatus = (typeof FLOCK_STATUSES)[number];

/** A linked GitHub issue's progress, as the seed and the adapter store it (K-6). */
export const ISSUE_STATUSES = ['investigating', 'in_review', 'shipped'] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];

/** A feedback note's state (W-81): the makers' out-of-band answer. */
export const FEEDBACK_NOTE_STATUSES = ['received', 'planned', 'fixed'] as const;
export type FeedbackNoteStatus = (typeof FEEDBACK_NOTE_STATUSES)[number];

/** A team invitation's state (W-61, W-79). */
export const INVITATION_STATUSES = ['pending', 'accepted'] as const;
export type InvitationStatus = (typeof INVITATION_STATUSES)[number];
