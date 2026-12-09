/**
 * Billing (track 9, decision 0006): Pigeon's own Stripe Billing state.
 * Pigeon never stores a card number (W-70, W-80) — only the brand and the
 * last four digits the Billing page shows. Amounts are cents, integers.
 */
import { index, integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import type { InvoiceStatus, PlanId } from '@/core/shared/enums';
import { organization, user } from './auth';

/**
 * Per-workspace subscription state. Stripe is the source of truth for
 * prices and periods; these columns answer the screens' questions without
 * a round trip. plan: fledgling | flock_trial | flock | airforce.
 * W-65 starts every workspace on Fledgling; W-69 allows exactly one trial.
 */
export const subscription = pgTable(
  'subscription',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    plan: text('plan').$type<PlanId>().notNull().default('fledgling'),
    stripeSubscriptionId: text('stripe_subscription_id'),
    /** Seat count in use and the plan's cap (W-64, W-65, W-71). */
    seatCount: integer('seat_count').notNull().default(0),
    seatLimit: integer('seat_limit').notNull().default(2),
    /** Conversation metering (W-66, W-67): resets monthly on the 1st. */
    conversationsUsed: integer('conversations_used').notNull().default(0),
    conversationLimit: integer('conversation_limit').notNull().default(100),
    conversationsResetAt: timestamp('conversations_reset_at', { withTimezone: true }),
    priceCents: integer('price_cents').notNull().default(0),
    /** W-69: one 14-day trial per workspace, at most. */
    trialStartedAt: timestamp('trial_started_at', { withTimezone: true }),
    trialEndsAt: timestamp('trial_ends_at', { withTimezone: true }),
    trialReminderSentAt: timestamp('trial_reminder_sent_at', { withTimezone: true }),
    /** W-75: cancellation runs to the end of the paid period and can be undone. */
    cancelAt: timestamp('cancel_at', { withTimezone: true }),
    currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }),
    /** W-74: retry window after a failed payment. */
    paymentRetryUntil: timestamp('payment_retry_until', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('subscription_org_unique').on(table.organizationId)],
);

/**
 * The card on file, brand and last four only (W-64, W-70, W-80). Never a
 * number Pigeon must keep secret, because none is stored.
 */
export const paymentCard = pgTable(
  'payment_card',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    stripePaymentMethodId: text('stripe_payment_method_id').notNull(),
    brand: text('brand').notNull(),
    last4: text('last4').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('payment_card_org_idx').on(table.organizationId)],
);

/**
 * Every payment makes an invoice (W-73): date, amount, status, and who was
 * billed. status: paid | open | void | uncollectible (Stripe's set).
 */
export const invoice = pgTable(
  'invoice',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    stripeInvoiceId: text('stripe_invoice_id').notNull(),
    amountCents: integer('amount_cents').notNull(),
    currency: text('currency').notNull().default('usd'),
    status: text('status').$type<InvoiceStatus>().notNull(),
    plan: text('plan').$type<PlanId>().notNull(),
    seatCount: integer('seat_count').notNull(),
    /** Card brand and last four, "Paid with" on the receipt (W-73). */
    cardBrand: text('card_brand'),
    cardLast4: text('card_last4'),
    /** Who was billed: the workspace owner (W-73, W-76). */
    billedToUserId: text('billed_to_user_id').references(() => user.id, { onDelete: 'set null' }),
    periodStart: timestamp('period_start', { withTimezone: true }).notNull(),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('invoice_stripe_unique').on(table.stripeInvoiceId),
    index('invoice_org_idx').on(table.organizationId, table.createdAt),
  ],
);

/**
 * One row per Stripe delivery Pigeon has processed (OD10-02, decision 0006's
 * "apply in one transaction with the event record"): the primary key is
 * Stripe's event id — replays carry the same id — so the record and the
 * state it reports land or roll back together, and an existing row proves
 * the event was fully applied. organizationId is null for deliveries that
 * carry no Pigeon workspace in their metadata (another integration's
 * webhook on the same account): Pigeon confirms receipt and applies nothing.
 */
export const webhookEvent = pgTable('webhook_event', {
  id: text('id').primaryKey(),
  organizationId: text('organization_id').references(() => organization.id, {
    onDelete: 'cascade',
  }),
  type: text('type').notNull(),
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
});
