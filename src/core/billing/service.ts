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
  PlanId,
} from '@/integrations/billing/types';
import { FLOCK_SEAT_PRICE_CENTS } from '@/integrations/billing/types';
import type { EmailConnector } from '@/integrations/email/types';
import {
  countConversation,
  getCard,
  getOrCreateSubscription,
  getSubscription,
  putCard,
  recordInvoice,
  settleInvoice,
  updateSubscription,
  type SubscriptionRow,
} from '@/data-access/billing';
import type { AnyDb } from '@/data-access/types';
import { getOrganizationOwner } from '@/data-access/workspace';
import { getEnv } from '@/env';
import { createEmailConnector } from '@/integrations/email';
import { resolveAdapterMode } from '@/integrations/modes';
import { ReceiptEmail, PaymentFailedEmail } from '@/emails/pigeon';
import { renderEmail } from '@/emails/render';
import { formatUsd } from '@/core/shared/money';
import { flockTotalCents } from './plans';
import { nextMonthlyPeriodEnd } from './dates';
import type { ResolvedBilling } from './connector';
import { shouldCountConversation } from './conversations';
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
 * The billing half cancels through the adapter (B-1): when Stripe still
 * holds a live subscription, it must stop billing — nulling the local id
 * alone left Stripe charging a subscription Pigeon had written off.
 */
export async function downgradeToFledgling(
  db: AnyDb,
  billing: BillingAdapter,
  organizationId: string,
): Promise<{ ok: true; reason: string } | { ok: false; code: 'already_on_fledgling' }> {
  const row = await getOrCreateSubscription(db, organizationId);
  const decision = decideDowngrade(snapshotOf(row));
  if (!decision.ok) return decision;
  // Null when Stripe holds nothing live (the webhook's deleted event got
  // there first, or a no-card trial never made one) — nothing to cancel.
  await billing.cancelSubscription(organizationId);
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
  /** Where the emails' "update card" link points (the /billing page). */
  returnUrl: string;
  /**
   * Where the hosted checkout sends the owner back — the route handler
   * that reconciles the session (W-70); defaults to returnUrl. The page
   * itself never reconciles: a render that wrote would run side effects
   * in a GET.
   */
  checkoutReturnUrl?: string;
}

/**
 * The owner emails a completed checkout or a paid retry fires (W-73,
 * W-74). Edges build the context; the email connector defaults to the
 * environment's mode-resolved one, and tests pass the double.
 */
export interface CheckoutNotify {
  context: CheckoutContext;
  email?: EmailConnector;
}

/** The email connector an email-sending domain uses when no test supplies one. */
function defaultEmailConnector(): EmailConnector {
  return createEmailConnector(resolveAdapterMode(getEnv()));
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
  options: { isCardChange?: boolean } = {},
): Promise<{ url: string; sessionId: string; display: AdapterCheckoutDisplay }> {
  const row = await getOrCreateSubscription(db, organizationId);
  const seats = Math.max(1, row.seatCount);
  const session = await billing.createCheckoutSession({
    organizationId,
    ownerEmail: context.ownerEmail,
    ownerName: context.ownerName,
    workspaceName: context.workspaceName,
    seats,
    returnUrl: context.checkoutReturnUrl ?? context.returnUrl,
    // A card change rides a setup-mode session (W-80): no new subscription,
    // the collected card becomes the one the next payment charges.
    isCardChange: options.isCardChange === true,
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

/** The checkout variants the billing page's buttons name (W-69, W-70, W-74, W-75). */
export type CheckoutVariant = 'trial' | 'change' | 'restart';

/**
 * What starting a checkout ended as: `hosted` carries the hosted page's
 * URL for the browser to follow; `returned` names the one-shot banner
 * event the /billing page shows (null when the row's true state needs no
 * banner).
 */
export type StartCheckoutOutcome =
  | { kind: 'hosted'; url: string }
  | { kind: 'returned'; event: 'card_added' | 'card_changed' | 'payment_fixed' | null };

/** The card the emulated in-process checkout "comes back" with (W-70). */
type EmulatedCard = { stripePaymentMethodId: string; brand: string; last4: string };

/**
 * The whole checkout orchestration (W-70, W-73, W-74, W-75, W-80), one
 * core function: which writes happen for each variant on each connector
 * mode. The edges — the billing page's action and the checkout-return
 * route — pass the owner's context and redirect to the outcome's target;
 * none of the domain decisions live there.
 */
export async function startCheckoutForOwner(
  db: AnyDb,
  resolved: ResolvedBilling,
  organizationId: string,
  variant: CheckoutVariant,
  context: CheckoutContext,
  emulatedCard: EmulatedCard,
  email?: EmailConnector,
): Promise<StartCheckoutOutcome> {
  const { billing, mode } = resolved;
  // The hosted page completes the flow: the webhook applies the session
  // when Stripe calls, and the checkout-return route applies the same
  // idempotent writes when the person lands back first (W-70).
  if (mode !== 'emulated') {
    // The variant rides along: a card change (W-80) asks the adapter for a
    // setup-mode session; every other variant starts (or restarts) the
    // subscription. The emulated branches below decide their own writes.
    const checkout = await startCheckout(db, billing, organizationId, context, {
      isCardChange: variant === 'change',
    });
    return { kind: 'hosted', url: checkout.url };
  }
  const notify: CheckoutNotify = { context, email };
  const row = await getSubscription(db, organizationId);
  if (
    variant === 'change' ||
    (variant === 'restart' && row?.plan === 'flock' && row.paymentRetryUntil)
  ) {
    // A card change (W-80), or "Update card" on a past-due workspace
    // (W-74): no new subscription — the card is stored, and the open
    // invoice is retried at once.
    await changeCard(db, billing, organizationId, emulatedCard.stripePaymentMethodId);
    if (variant === 'restart') {
      const result = await retryPaymentAfterCardUpdate(db, billing, organizationId, notify);
      return { kind: 'returned', event: result.paid ? 'payment_fixed' : null };
    }
    return { kind: 'returned', event: 'card_changed' };
  }
  if (variant === 'trial') {
    // W-70: the card is stored, the trial moves to Flock, and the first
    // payment waits for the trial's end — the period runs one calendar
    // month, never a raw ms count.
    await completeCardCheckout(db, billing, organizationId, emulatedCard);
    const current = await getSubscription(db, organizationId);
    await updateSubscription(db, organizationId, {
      currentPeriodEnd: nextMonthlyPeriodEnd(new Date()),
      seatCount: Math.max(1, current?.seatCount ?? 0),
    });
    return { kind: 'returned', event: 'card_added' };
  }
  // W-73: a full payment checkout — Fledgling to Flock, or "Start Flock
  // again" (W-75). The double's hosted page completes the payment; the
  // same domain path the webhook uses applies the subscription, the
  // invoice row and the receipt email. The row's true state draws: paid
  // Flock, or past-due with the failure email sent when the forced
  // decline was armed (W-74).
  const checkout = await startCheckout(db, billing, organizationId, context);
  const completed = await billing.retrieveCheckoutSession(checkout.sessionId);
  if (completed) await applyCompletedCheckout(db, completed, notify);
  return { kind: 'returned', event: null };
}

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
 * The failure email's context: who it goes to and where "Update card"
 * points. A full CheckoutContext satisfies it; the webhook path builds
 * it from the workspace's owner row instead.
 */
export type PaymentFailureContext = Pick<
  CheckoutContext,
  'ownerEmail' | 'workspaceName' | 'returnUrl'
>;

/**
 * A payment failed (W-74): the owner gets an email, Pigeon keeps working,
 * and the payment is retried for 14 days. The stored amount is what
 * Stripe attempted — the adapter's invoice, to the cent (W-77).
 *
 * The two legs are separate exports because the webhook applies events in
 * a db.transaction: the state changes (this window and the open invoice
 * row) belong inside the transaction, but the email is a provider call —
 * it fires only after the commit (OD10-02's rule for the receipt applies
 * to every provider call). The composed form below serves the service's
 * own paths, which run outside any transaction.
 */
export async function openPaymentFailureWindow(
  db: AnyDb,
  organizationId: string,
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
      seatCount: Math.max(1, Math.round(invoice.amountCents / FLOCK_SEAT_PRICE_CENTS)),
      periodStart: new Date(invoice.periodStart),
      paidAt: null,
    });
  }
  return { retryUntil, invoice };
}

/**
 * The owner's failure email (W-73): what failed, what it cost, when the
 * next try comes and when the 14-day window closes (Q-10's wording
 * pattern). A provider call — never inside a transaction.
 */
export async function sendPaymentFailureEmail(
  db: AnyDb,
  email: EmailConnector,
  organizationId: string,
  context: PaymentFailureContext,
  result: PaymentFailedResult,
  now: Date = new Date(),
): Promise<void> {
  const { retryUntil, invoice } = result;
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
}

/**
 * Both legs of a payment failure in one call, for paths outside a
 * transaction (the retry decline's honest recording, B-11).
 */
export async function recordPaymentFailure(
  db: AnyDb,
  email: EmailConnector,
  organizationId: string,
  context: PaymentFailureContext,
  invoice: AdapterInvoice | null,
  now: Date = new Date(),
): Promise<PaymentFailedResult> {
  const result = await openPaymentFailureWindow(db, organizationId, invoice, now);
  await sendPaymentFailureEmail(db, email, organizationId, context, result, now);
  return result;
}

/**
 * The retry after a card update (W-74): tried at once; when it goes
 * through, the invoice is stored exactly as Stripe charged it (W-77)
 * and the owner gets the receipt (W-73) — once per invoice, so a
 * webhook replay cannot email it twice.
 */
export async function retryPaymentAfterCardUpdate(
  db: AnyDb,
  billing: BillingAdapter,
  organizationId: string,
  notify?: CheckoutNotify,
): Promise<{ paid: boolean; invoice: AdapterInvoice | null }> {
  const result = await billing.retryPayment(organizationId);
  if (result.paid && result.invoice) {
    const { created } = await recordInvoice(db, organizationId, {
      stripeInvoiceId: result.invoice.stripeInvoiceId,
      amountCents: result.invoice.amountCents,
      currency: result.invoice.currency,
      status: result.invoice.status,
      plan: 'flock',
      seatCount: Math.round(result.invoice.amountCents / FLOCK_SEAT_PRICE_CENTS),
      periodStart: new Date(result.invoice.periodStart),
      paidAt: result.invoice.paidAt ? new Date(result.invoice.paidAt) : null,
    });
    // When the decline already recorded this invoice open (W-74), the
    // insert above did nothing — settle the same row so the "Didn't go
    // through" invoice resolves. The receipt rides the open → paid
    // transition exactly as it rides a create, once per invoice either
    // way.
    const settled =
      created ||
      (await settleInvoice(
        db,
        organizationId,
        result.invoice.stripeInvoiceId,
        result.invoice.paidAt ? new Date(result.invoice.paidAt) : new Date(),
      ));
    await updateSubscription(db, organizationId, { paymentRetryUntil: null });
    if (notify && settled && result.invoice.amountCents > 0) {
      // B-8: a $0 invoice gets a row, never a receipt.
      await sendOwnerReceipt(db, notify.email ?? defaultEmailConnector(), organizationId, {
        amountCents: result.invoice.amountCents,
        periodStart: new Date(result.invoice.periodStart),
        seats: Math.round(result.invoice.amountCents / FLOCK_SEAT_PRICE_CENTS),
      });
    }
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
  return getOrganizationOwner(db, organizationId);
}

/**
 * Applies a completed hosted checkout (W-70): store the card (brand and
 * last four only), sync the subscription Stripe created, record the first
 * invoice when the checkout charged at once, and move a trial to Flock.
 * Every write is idempotent, so the /billing return path and the webhook
 * can both apply the same checkout safely — whoever lands first, never twice.
 * When `notify` is given, the money-moving outcomes email the owner: a
 * paid invoice its receipt (W-73), a declined one the failure email and
 * the 14-day retry window (W-74). The webhook path passes none — its
 * receipt rides the invoice.paid event instead.
 */
export async function applyCompletedCheckout(
  db: AnyDb,
  checkout: CompletedCheckout,
  notify?: CheckoutNotify,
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
    const { created } = await recordInvoice(db, organizationId, {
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
    if (notify && created) {
      const sender = notify.email ?? defaultEmailConnector();
      if (invoice.status === 'paid' && invoice.amountCents > 0) {
        // B-8: a $0 checkout invoice (a coupon's plan) gets a row, never
        // a "$0.00 receipt".
        await sendOwnerReceipt(db, sender, organizationId, {
          amountCents: invoice.amountCents,
          periodStart: new Date(invoice.periodStart),
          seats: Math.max(1, Math.round(invoice.amountCents / FLOCK_SEAT_PRICE_CENTS)),
        });
      } else if (invoice.status !== 'paid') {
        // W-74: the checkout's first payment declined — the owner email
        // and the 14-day retry window, exactly as an invoice payment_failed.
        await recordPaymentFailure(db, sender, organizationId, notify.context, invoice);
      }
    }
  }
}

/**
 * The /billing return path (W-70): the person is back from the hosted
 * page with the session id in the URL. Reading the session back through
 * the adapter finishes the flow even when the webhook has not landed yet;
 * the webhook repeats the same idempotent writes when it does. A card
 * change on a past-due workspace retries the payment at once (W-74).
 * Returns the one-shot banner event the page should show, or null when
 * the session is not complete (the webhook decides) or belongs to another
 * workspace.
 */
export async function completeCheckoutFromReturn(
  db: AnyDb,
  billing: BillingAdapter,
  organizationId: string,
  sessionId: string,
  notify?: CheckoutNotify,
): Promise<'card_added' | 'card_changed' | 'payment_fixed' | null> {
  const checkout = await billing.retrieveCheckoutSession(sessionId);
  if (!checkout || checkout.organizationId !== organizationId) return null;
  const row = await getSubscription(db, organizationId);
  const wasPastDue = row?.plan === 'flock' && row.paymentRetryUntil !== null;
  await applyCompletedCheckout(db, checkout, notify);
  if (wasPastDue && !checkout.subscription) {
    // W-74: the card just changed on a workspace already in the retry
    // window — the payment is tried again at once, with 'Payment went
    // through' when it lands.
    const result = await retryPaymentAfterCardUpdate(db, billing, organizationId, notify);
    return result.paid ? 'payment_fixed' : 'card_changed';
  }
  return checkout.subscription ? 'card_added' : 'card_changed';
}

/**
 * A new conversation arrived (W-67): count it against the meter on the
 * plan that meters — messages always arrive, and the counter tells the
 * truth about them. The intake edges call this inside their loud-catch
 * seams, so a counting failure is visible but never fails the intake.
 */
export async function recordConversationStarted(db: AnyDb, organizationId: string): Promise<void> {
  const row = await getOrCreateSubscription(db, organizationId);
  if (!shouldCountConversation({ plan: row.plan as PlanId })) return;
  await countConversation(db, organizationId);
}

/** The owner's receipt email (W-73): "Your Pigeon receipt for <date>", from Pigeon's own address (Q-10), amount exactly what was charged (W-77). */
export async function sendOwnerReceipt(
  db: AnyDb,
  email: EmailConnector,
  organizationId: string,
  invoice: { amountCents: number; periodStart: Date; seats: number },
): Promise<void> {
  const owner = await ownerOf(db, organizationId);
  if (!owner) return;
  const card = await getCard(db, organizationId);
  const day = invoice.periodStart.toLocaleDateString('en-US', { timeZone: 'UTC' });
  const rendered = await renderEmail(
    ReceiptEmail({
      date: day,
      workspaceName: owner.workspaceName,
      planName: 'Flock',
      seats: invoice.seats,
      seatPrice: formatUsd(2900),
      cardBrand: card?.brand ?? 'card',
      cardLast4: card?.last4 ?? '····',
      total: formatUsd(invoice.amountCents),
      nextPaymentAmount: formatUsd(invoice.amountCents),
      nextPaymentDate: 'in a month',
      receiptUrl: '',
    }),
  );
  await email.send({
    from: 'Pigeon <hello@trypigeon.app>',
    to: owner.email,
    subject: `Your Pigeon receipt for ${day}`,
    html: rendered.html,
    text: rendered.text,
  });
}
