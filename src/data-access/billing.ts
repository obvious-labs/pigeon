/**
 * Billing data access: the subscription row, the card on file, and the
 * invoices, for the billing core (track 9). Every function takes
 * `organizationId` and filters on it — scope by construction (AGENTS.md).
 * Amounts are cents, integers; what Stripe charged is the only source (W-77).
 */
import { and, asc, eq, gt, isNotNull, isNull, lt, or, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';

import { startOfUtcMonth } from '@/core/shared/dates';
import { invoice, member, organization, paymentCard, subscription, user, webhookEvent } from '@/db/schema';
import { memberUserJoin } from './scoping';
import type { AnyDb } from './types';

export type SubscriptionRow = typeof subscription.$inferSelect;
export type InvoiceRow = typeof invoice.$inferSelect;
export type CardRow = typeof paymentCard.$inferSelect;
export type WebhookEventRow = typeof webhookEvent.$inferSelect;

/**
 * The event receipt (OD10-02): insert the delivery's record and report
 * whether it is new. A replay lands on the event id's primary key and
 * inserts nothing, so "no row returned" means this exact event was
 * already applied — the caller confirms receipt without applying twice.
 */
export async function recordWebhookEvent(
  db: AnyDb,
  event: Omit<WebhookEventRow, 'receivedAt'>,
): Promise<boolean> {
  const rows = await db
    .insert(webhookEvent)
    .values(event)
    .onConflictDoNothing()
    .returning({ id: webhookEvent.id });
  return rows.length > 0;
}

/** Whether the delivery has been processed before (the replay fast path). */
export async function hasWebhookEvent(db: AnyDb, id: string): Promise<boolean> {
  const rows = await db
    .select({ id: webhookEvent.id })
    .from(webhookEvent)
    .where(eq(webhookEvent.id, id))
    .limit(1);
  return rows.length > 0;
}

/**
 * Count one new conversation against the monthly meter (W-67): the count
 * advances on every new conversation while Fledgling — messages keep
 * arriving past the limit, and the counter tells the truth about it.
 * The caller checks `shouldCountConversation` first.
 */
export async function countConversation(db: AnyDb, organizationId: string): Promise<void> {
  await getOrCreateSubscription(db, organizationId);
  await db
    .update(subscription)
    .set({ conversationsUsed: sql`${subscription.conversationsUsed} + 1` })
    .where(eq(subscription.organizationId, organizationId));
}

/** The one subscription row per workspace; created on first read (W-65). */
export async function getOrCreateSubscription(
  db: AnyDb,
  organizationId: string,
): Promise<SubscriptionRow> {
  const existing = await db
    .select()
    .from(subscription)
    .where(eq(subscription.organizationId, organizationId));
  if (existing[0]) return existing[0];
  const created = await db
    .insert(subscription)
    .values({ id: randomUUID(), organizationId })
    .onConflictDoNothing()
    .returning();
  if (created[0]) return created[0];
  const raced = await db
    .select()
    .from(subscription)
    .where(eq(subscription.organizationId, organizationId));
  if (!raced[0]) throw new Error(`No subscription row for ${organizationId}`);
  return raced[0];
}

export async function getSubscription(
  db: AnyDb,
  organizationId: string,
): Promise<SubscriptionRow | undefined> {
  const rows = await db
    .select()
    .from(subscription)
    .where(eq(subscription.organizationId, organizationId));
  return rows[0];
}

export async function updateSubscription(
  db: AnyDb,
  organizationId: string,
  changes: Partial<typeof subscription.$inferInsert>,
): Promise<SubscriptionRow> {
  // Webhook events and failure paths can arrive before any screen has read
  // the workspace: create the row rather than lose the event (W-65).
  await getOrCreateSubscription(db, organizationId);
  const rows = await db
    .update(subscription)
    .set(changes)
    .where(eq(subscription.organizationId, organizationId))
    .returning();
  if (!rows[0]) throw new Error(`No subscription row for ${organizationId}`);
  return rows[0];
}

export async function getCard(db: AnyDb, organizationId: string): Promise<CardRow | undefined> {
  const rows = await db
    .select()
    .from(paymentCard)
    .where(eq(paymentCard.organizationId, organizationId));
  return rows[0];
}

/** Replaces the card row, brand and last four only (W-70, W-80). */
export async function putCard(
  db: AnyDb,
  organizationId: string,
  card: { stripePaymentMethodId: string; brand: string; last4: string },
): Promise<CardRow> {
  await db.delete(paymentCard).where(eq(paymentCard.organizationId, organizationId));
  const rows = await db
    .insert(paymentCard)
    .values({ id: randomUUID(), organizationId, ...card })
    .returning();
  if (!rows[0]) throw new Error(`Card row for ${organizationId} vanished after insert`);
  return rows[0];
}

export async function listInvoices(db: AnyDb, organizationId: string): Promise<InvoiceRow[]> {
  return db
    .select()
    .from(invoice)
    .where(eq(invoice.organizationId, organizationId))
    .orderBy(asc(invoice.createdAt));
}

/**
 * Records an invoice exactly as Stripe charged it (W-73, W-77). Idempotent
 * on the Stripe invoice id, so a webhook replay cannot double-write — the
 * result says whether this call created the row, and the receipt email
 * waits on it. The caller supplies the invoice's fields; id and
 * organizationId are set here.
 */
export async function recordInvoice(
  db: AnyDb,
  organizationId: string,
  data: Omit<typeof invoice.$inferInsert, 'id' | 'organizationId'>,
): Promise<{ invoice: InvoiceRow; created: boolean }> {
  const rows = await db
    .insert(invoice)
    .values({ id: randomUUID(), organizationId, ...data })
    .onConflictDoNothing({ target: invoice.stripeInvoiceId })
    .returning();
  if (rows[0]) return { invoice: rows[0], created: true };
  const existing = await db
    .select()
    .from(invoice)
    .where(
      and(
        eq(invoice.organizationId, organizationId),
        eq(invoice.stripeInvoiceId, data.stripeInvoiceId),
      ),
    );
  if (!existing[0]) throw new Error(`Invoice ${data.stripeInvoiceId} vanished after upsert`);
  return { invoice: existing[0], created: false };
}

/**
 * Settles a recorded invoice: open → paid, on the day the retried payment
 * landed (W-74). recordInvoice never rewrites a row — its idempotency is
 * what makes a webhook replay safe — so the recovery leg settles the same
 * row here, once: the update only matches a row that is not already paid.
 * Returns whether this call flipped it.
 */
export async function settleInvoice(
  db: AnyDb,
  organizationId: string,
  stripeInvoiceId: string,
  paidAt: Date,
): Promise<boolean> {
  const rows = await db
    .update(invoice)
    .set({ status: 'paid', paidAt })
    .where(
      and(
        eq(invoice.organizationId, organizationId),
        eq(invoice.stripeInvoiceId, stripeInvoiceId),
        sql`${invoice.status} <> 'paid'`,
      ),
    )
    .returning();
  return rows.length > 0;
}

/**
 * The monthly conversation-count reset (W-67): every workspace's meter
 * starts again at once, on the first of the month, UTC. The guard is the
 * billing month itself (OD10-03): only rows whose `conversationsResetAt`
 * predates the current UTC month's start are touched, so a redelivered or
 * manually re-run cron mid-month is a no-op instead of wiping real usage —
 * the idempotency the docstring promised and the query now keeps. Returns
 * the workspaces whose count moved — a second same-month run resets
 * nothing and reports none.
 */
export async function resetConversationCounts(db: AnyDb, now: Date): Promise<string[]> {
  const rows = await db
    .update(subscription)
    .set({ conversationsUsed: 0, conversationsResetAt: now })
    .where(
      and(
        gt(subscription.conversationsUsed, 0),
        // Never reset this month: a null stamp is a workspace the reset
        // has not reached yet (or predates the guard).
        or(
          isNull(subscription.conversationsResetAt),
          lt(subscription.conversationsResetAt, startOfUtcMonth(now)),
        ),
      ),
    )
    .returning();
  return rows.map((row) => row.organizationId);
}

/**
 * The trial-ending reminder's candidates (W-71): every workspace still on
 * `flock_trial` whose reminder was never sent, with the owner the email
 * belongs to — the member row with the owner role (W-76), whose user row
 * carries the address.
 */
export async function listTrialReminderCandidates(
  db: AnyDb,
): Promise<{ subscription: SubscriptionRow; workspaceName: string; ownerEmail: string }[]> {
  return db
    .select({
      subscription,
      workspaceName: organization.name,
      ownerEmail: user.email,
    })
    .from(subscription)
    .innerJoin(organization, eq(organization.id, subscription.organizationId))
    .innerJoin(
      member,
      and(eq(member.organizationId, subscription.organizationId), eq(member.role, 'owner')),
    )
    .innerJoin(user, memberUserJoin)
    .where(
      and(
        eq(subscription.plan, 'flock_trial'),
        isNull(subscription.trialReminderSentAt),
        isNotNull(subscription.trialEndsAt),
      ),
    );
}

/** The Flock workspaces inside the 14-day payment-retry window (W-74). */
export async function listFlockSubscriptionsInRetry(db: AnyDb): Promise<SubscriptionRow[]> {
  return db
    .select()
    .from(subscription)
    .where(and(eq(subscription.plan, 'flock'), isNotNull(subscription.paymentRetryUntil)));
}

/** The cancelled Flocks still inside their paid-through day (W-75). */
export async function listCancelledFlockSubscriptions(db: AnyDb): Promise<SubscriptionRow[]> {
  return db
    .select()
    .from(subscription)
    .where(and(eq(subscription.plan, 'flock'), isNotNull(subscription.cancelAt)));
}

/** Every workspace still on the Flock trial (W-71's daily expiry sweep). */
export async function listFlockTrialSubscriptions(db: AnyDb): Promise<SubscriptionRow[]> {
  return db.select().from(subscription).where(eq(subscription.plan, 'flock_trial'));
}
