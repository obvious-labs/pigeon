/**
 * The billing service (track 9): the state machine's transitions applied
 * to the workspace's subscription row, with the adapter calls and the
 * owner emails each flow sends. Every function takes the db handle and
 * the organizationId — scope by construction (AGENTS.md).
 */
import type {
  BillingAdapter,
  AdapterInvoice,
  CompletedCheckout,
} from '@/integrations/billing/types';
import { FLOCK_SEAT_PRICE_CENTS } from '@/integrations/billing/types';
import type { EmailConnector } from '@/integrations/email/types';
import {
  getCard,
  getOrCreateSubscription,
  putCard,
  recordInvoice,
  updateSubscription,
  type SubscriptionRow,
} from '@/data-access/billing';
import type { AnyDb } from '@/data-access/types';
import { member, organization, user } from '@/db/schema';
import { and, eq } from 'drizzle-orm';
import { PaymentFailedEmail } from '@/emails/pigeon';
import { renderEmail } from '@/emails/render';
import { formatUsd, flockTotalCents } from './plans';
import {
  decideCancel,
  decideDowngrade,
  decideTrialStart,
  isTrialExpired,
  paymentRetryDeadline,
  type SubscriptionSnapshot,
} from './state-machine';

/** The fields the state machine reads off a subscription row. @public — the edges build snapshots (later package). */
export function snapshotOf(row: SubscriptionRow): SubscriptionSnapshot {
  return {
    plan: row.plan as SubscriptionSnapshot['plan'],
    trialEndsAt: row.trialEndsAt,
    trialStartedAt: row.trialStartedAt,
    trialReminderSentAt: row.trialReminderSentAt,
    cancelAt: row.cancelAt,
    currentPeriodEnd: row.currentPeriodEnd,
    paymentRetryUntil: row.paymentRetryUntil,
  };
}

export type StartTrialResult =
  | { ok: true; plan: 'flock_trial'; trialEndsAt: Date }
  | { ok: false; code: 'already_trialed' | 'not_on_fledgling' };

/**
 * "Try Flock free for 14 days" (W-69): starts at once, no card, one trial
 * per workspace. Idempotent on the outcome: a second press cannot extend
 * or restart a trial. The trial needs no card and makes no Stripe call,
 * so the service touches no billing adapter — a fresh workspace starts
 * the trial straight from the sign-up CTA (P-7), and the billing screens
 * (W-69) call the same function.
 */
export async function startTrial(
  db: AnyDb,
  organizationId: string,
  now: Date = new Date(),
): Promise<StartTrialResult> {
  const row = await getOrCreateSubscription(db, organizationId);
  const decision = decideTrialStart(snapshotOf(row), now);
  if (!decision.ok) return decision;
  await updateSubscription(db, organizationId, {
    plan: 'flock_trial',
    trialStartedAt: now,
    trialEndsAt: decision.trialEndsAt,
    seatLimit: 2,
    conversationLimit: 100,
  });
  return { ok: true, plan: 'flock_trial', trialEndsAt: decision.trialEndsAt };
}

export type CancelResult =
  { ok: true; cancelAt: Date } | { ok: false; code: 'not_on_flock' | 'already_cancelled' };

/** "Cancel Flock" (W-75): runs to the period's end, undoable until then. */
export async function cancelFlock(
  db: AnyDb,
  billing: BillingAdapter,
  organizationId: string,
  now: Date = new Date(),
): Promise<CancelResult> {
  const row = await getOrCreateSubscription(db, organizationId);
  const decision = decideCancel(snapshotOf(row), now);
  if (!decision.ok) return decision;
  if (row.stripeSubscriptionId) {
    await billing.cancelAtPeriodEnd(organizationId);
  }
  await updateSubscription(db, organizationId, { cancelAt: decision.cancelAt });
  return { ok: true, cancelAt: decision.cancelAt };
}

/** The undo of a cancellation, until the day it runs out (W-75). */
export async function resumeFlock(db: AnyDb, billing: BillingAdapter, organizationId: string) {
  const row = await getOrCreateSubscription(db, organizationId);
  if (row.plan !== 'flock' || row.cancelAt === null) {
    return { ok: false as const, code: 'nothing_to_resume' as const };
  }
  if (row.stripeSubscriptionId) {
    await billing.resumeSubscription(organizationId);
  }
  await updateSubscription(db, organizationId, { cancelAt: null });
  return { ok: true as const };
}

/**
 * The downgrade (W-71, W-74, W-75): back to Fledgling, nothing deleted,
 * the card row kept for "Start Flock again". The seat cap drops to 2 and
 * the conversation limit returns; the counts themselves are untouched.
 */
export async function downgradeToFledgling(
  db: AnyDb,
  organizationId: string,
): Promise<{ ok: true; reason: string } | { ok: false; code: 'already_on_fledgling' }> {
  const row = await getOrCreateSubscription(db, organizationId);
  const decision = decideDowngrade(snapshotOf(row));
  if (!decision.ok) return decision;
  await updateSubscription(db, organizationId, {
    plan: 'fledgling',
    seatLimit: 2,
    conversationLimit: 100,
    trialEndsAt: null,
    cancelAt: null,
    paymentRetryUntil: null,
    // No active Stripe subscription remains; a fresh checkout makes a new one.
    stripeSubscriptionId: null,
  });
  return { ok: true, reason: decision.reason };
}

export interface CheckoutContext {
  ownerEmail: string;
  ownerName: string;
  workspaceName: string;
  returnUrl: string;
}

/**
 * "Add a card" (W-70): opens the hosted page, which shows the plan, the
 * seats, the total a month and the first payment's date before anything
 * is paid. Pigeon receives no card number — the adapter has nowhere to
 * put one. An active trial hands its end to the session, so Stripe sets
 * the trial at subscription creation and the first payment waits for it.
 */
export async function startCheckout(
  db: AnyDb,
  billing: BillingAdapter,
  organizationId: string,
  context: CheckoutContext,
): Promise<{ url: string; sessionId: string; display: AdapterCheckoutDisplay }> {
  const row = await getOrCreateSubscription(db, organizationId);
  const seats = Math.max(1, row.seatCount);
  const session = await billing.createCheckoutSession({
    organizationId,
    ownerEmail: context.ownerEmail,
    ownerName: context.ownerName,
    workspaceName: context.workspaceName,
    seats,
    returnUrl: context.returnUrl,
    trialEndAt:
      row.plan === 'flock_trial' ? (row.trialEndsAt?.toISOString() ?? undefined) : undefined,
  });
  return { url: session.url, sessionId: session.sessionId, display: session.display };
}

type AdapterCheckoutDisplay = {
  planName: string;
  seats: number;
  total: string;
  firstPaymentDate: string;
};

/**
 * The card comes back from the hosted page (W-70): store brand and last
 * four only, and start Flock when the checkout was a trial's "Add a card".
 */
export async function completeCardCheckout(
  db: AnyDb,
  billing: BillingAdapter,
  organizationId: string,
  card: { stripePaymentMethodId: string; brand: string; last4: string },
): Promise<{ cardStored: boolean }> {
  await putCard(db, organizationId, card);
  await startFlockAfterTrial(db, organizationId);
  return { cardStored: true };
}

/** A trial whose card is added becomes paid Flock at once; the first payment waits for the trial's end (W-70). Idempotent by plan. */
async function startFlockAfterTrial(db: AnyDb, organizationId: string): Promise<void> {
  const row = await getOrCreateSubscription(db, organizationId);
  if (row.plan !== 'flock_trial') return;
  await updateSubscription(db, organizationId, {
    plan: 'flock',
    seatLimit: 2,
    conversationLimit: 100,
  });
}

/** "Change card" (W-80): the new card pays the next payment. */
export async function changeCard(
  db: AnyDb,
  billing: BillingAdapter,
  organizationId: string,
  stripePaymentMethodId: string,
): Promise<{ brand: string; last4: string }> {
  const card = await billing.updateCard(organizationId, stripePaymentMethodId);
  await putCard(db, organizationId, card);
  return { brand: card.brand, last4: card.last4 };
}

export interface PaymentFailedResult {
  retryUntil: Date;
  invoice: AdapterInvoice | null;
}

/**
 * A payment failed (W-74): the owner gets an email, Pigeon keeps working,
 * and the payment is retried for 14 days. The stored amount is what
 * Stripe attempted — the adapter's invoice, to the cent (W-77).
 */
export async function recordPaymentFailure(
  db: AnyDb,
  billing: BillingAdapter,
  email: EmailConnector,
  organizationId: string,
  context: CheckoutContext,
  invoice: AdapterInvoice | null,
  now: Date = new Date(),
): Promise<PaymentFailedResult> {
  const retryUntil = paymentRetryDeadline(now);
  await updateSubscription(db, organizationId, { paymentRetryUntil: retryUntil });
  if (invoice) {
    await recordInvoice(db, organizationId, {
      stripeInvoiceId: invoice.stripeInvoiceId,
      amountCents: invoice.amountCents,
      currency: invoice.currency,
      status: invoice.status,
      plan: 'flock',
      seatCount: Math.round(invoice.amountCents / FLOCK_SEAT_PRICE_CENTS),
      periodStart: new Date(invoice.periodStart),
      paidAt: null,
    });
  }
  const card = await getCard(db, organizationId);
  const nextTry = new Date(now);
  nextTry.setUTCDate(nextTry.getUTCDate() + 3);
  const rendered = await renderEmail(
    PaymentFailedEmail({
      workspaceName: context.workspaceName,
      planName: 'Flock',
      amount: invoice ? formatUsd(invoice.amountCents) : formatUsd(0),
      cardBrand: card?.brand ?? 'card',
      cardLast4: card?.last4 ?? '····',
      failedOn: now.toLocaleDateString('en-US', { timeZone: 'UTC' }),
      nextTryDate: nextTry.toLocaleDateString('en-US', { timeZone: 'UTC' }),
      finalDate: retryUntil.toLocaleDateString('en-US', { timeZone: 'UTC' }),
      updateCardUrl: context.returnUrl,
    }),
  );
  await email.send({
    from: 'Pigeon <hello@trypigeon.app>',
    to: context.ownerEmail,
    subject: 'Your last payment didn\u2019t go through.',
    html: rendered.html,
    text: rendered.text,
  });
  return { retryUntil, invoice };
}

/**
 * The retry after a card update (W-74): tried at once; when it goes
 * through, the invoice is stored exactly as Stripe charged it (W-77).
 */
export async function retryPaymentAfterCardUpdate(
  db: AnyDb,
  billing: BillingAdapter,
  organizationId: string,
): Promise<{ paid: boolean; invoice: AdapterInvoice | null }> {
  const result = await billing.retryPayment(organizationId);
  if (result.paid && result.invoice) {
    await recordInvoice(db, organizationId, {
      stripeInvoiceId: result.invoice.stripeInvoiceId,
      amountCents: result.invoice.amountCents,
      currency: result.invoice.currency,
      status: result.invoice.status,
      plan: 'flock',
      seatCount: Math.round(result.invoice.amountCents / FLOCK_SEAT_PRICE_CENTS),
      periodStart: new Date(result.invoice.periodStart),
      paidAt: result.invoice.paidAt ? new Date(result.invoice.paidAt) : null,
    });
    await updateSubscription(db, organizationId, { paymentRetryUntil: null });
  }
  return { paid: result.paid, invoice: result.invoice };
}

/** The trial's expiry check, for the daily job (W-71). */
export async function findTrialExpired(
  db: AnyDb,
  organizationId: string,
  now: Date = new Date(),
): Promise<boolean> {
  const row = await getOrCreateSubscription(db, organizationId);
  return isTrialExpired(snapshotOf(row), now);
}

/** The monthly total Flock charges for the current seats, in cents (W-72). @public — shown on the invite quote (later package). */
export function currentMonthlyTotalCents(row: SubscriptionRow): number {
  return flockTotalCents(Math.max(1, row.seatCount));
}

/**
 * The workspace's owner member and user, for the receipt's addressee and
 * the invoice's "billed to" (W-73, W-76). Undefined when the roster has
 * no owner yet (a workspace still being set up).
 */
export async function ownerOf(db: AnyDb, organizationId: string) {
  const rows = await db
    .select({ userId: user.id, email: user.email, workspaceName: organization.name })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(and(eq(member.organizationId, organizationId), eq(member.role, 'owner')))
    .limit(1);
  return rows[0];
}

/**
 * Applies a completed hosted checkout (W-70): store the card (brand and
 * last four only), sync the subscription Stripe created, record the first
 * invoice when the checkout charged at once, and move a trial to Flock.
 * Every write is idempotent, so the /billing return path and the webhook
 * can both apply the same checkout safely — whoever lands first, never twice.
 */
export async function applyCompletedCheckout(
  db: AnyDb,
  checkout: CompletedCheckout,
): Promise<void> {
  const { organizationId, card, subscription, invoice } = checkout;
  if (card) {
    await putCard(db, organizationId, card);
  }
  if (subscription) {
    await updateSubscription(db, organizationId, {
      // A checkout that created the subscription sets the plan outright —
      // a workspace buying Flock straight from Fledgling (no trial, or a
      // trial that already expired) must land on Flock, and a trialing
      // subscription means the trial is still running (decision 0006:
      // the trial is set at subscription creation).
      plan: subscription.status === 'trialing' ? 'flock_trial' : 'flock',
      seatLimit: 2,
      conversationLimit: 100,
      stripeSubscriptionId: subscription.stripeSubscriptionId,
      currentPeriodEnd: new Date(subscription.currentPeriodEnd),
      seatCount: Math.max(1, subscription.seats),
    });
  } else {
    // A card-only session (add/change card): a trial whose card is added
    // becomes paid Flock at once; the first payment waits for the end (W-70).
    await startFlockAfterTrial(db, organizationId);
  }
  if (invoice) {
    const owner = await ownerOf(db, organizationId);
    await recordInvoice(db, organizationId, {
      stripeInvoiceId: invoice.stripeInvoiceId,
      amountCents: invoice.amountCents,
      currency: invoice.currency,
      status: invoice.status,
      plan: 'flock',
      seatCount: Math.max(1, Math.round(invoice.amountCents / FLOCK_SEAT_PRICE_CENTS)),
      periodStart: new Date(invoice.periodStart),
      paidAt: invoice.paidAt ? new Date(invoice.paidAt) : null,
      cardBrand: card?.brand ?? null,
      cardLast4: card?.last4 ?? null,
      billedToUserId: owner?.userId ?? null,
    });
  }
}

/**
 * The /billing return path (W-70): the person is back from the hosted
 * page with the session id in the URL. Reading the session back through
 * the adapter finishes the flow even when the webhook has not landed yet;
 * the webhook repeats the same idempotent writes when it does. Returns
 * the one-shot banner event the page should show, or null when the
 * session is not complete (the webhook decides) or belongs to another
 * workspace.
 */
export async function completeCheckoutFromReturn(
  db: AnyDb,
  billing: BillingAdapter,
  organizationId: string,
  sessionId: string,
): Promise<'card_added' | 'card_changed' | null> {
  const checkout = await billing.retrieveCheckoutSession(sessionId);
  if (!checkout || checkout.organizationId !== organizationId) return null;
  await applyCompletedCheckout(db, checkout);
  return checkout.subscription ? 'card_added' : 'card_changed';
}
