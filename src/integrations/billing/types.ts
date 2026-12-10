/**
 * The billing adapter's intent (decision 0006): Pigeon's own Stripe Billing,
 * test mode only in v1. This is Pigeon as the *merchant* — separate from the
 * Stripe connector (the team's own account, src/integrations/stripe), which
 * reads a customer's charges. The adapter exposes what the billing domain
 * needs, never SDK types: hosted checkout, the card on file, invoices, and
 * payment retries. Card numbers never reach Pigeon (W-70, W-80).
 */

/** The seat price on Flock, in cents (decision 0006: $29 per seat a month). */
export const FLOCK_SEAT_PRICE_CENTS = 2900;

/** The trial's length in days (W-69). */
export const TRIAL_DAYS = 14;

/** How long a failed payment is retried before the downgrade (W-74). @public — read by the retry schedule (later package). */
export const PAYMENT_RETRY_DAYS = 14;

/** The events Pigeon's billing webhook endpoint subscribes to (decision 0006). */
export type BillingEventType =
  | 'checkout.session.completed'
  | 'invoice.paid'
  | 'invoice.payment_failed'
  | 'customer.subscription.updated'
  | 'customer.subscription.deleted';

/** The four plans (W-64), from the shared tuple. */
import type { PlanId } from '@/core/shared/enums';

export type { PlanId };

export interface Plan {
  id: PlanId;
  /** The name the screens show: "Fledgling", "Flock trial", "Flock". */
  name: string;
  /** Seats included; Flock's seats grow with invites (W-72). */
  seatLimit: number;
  /** Conversations a month; Flock has none (W-67). */
  conversationLimit: number | null;
  priceCents: number;
}

export interface CheckoutSessionRequest {
  organizationId: string;
  /** Who the workspace bills (W-73, W-76): the owner's email. */
  ownerEmail: string;
  ownerName: string;
  workspaceName: string;
  /** Seats the subscription starts with. */
  seats: number;
  /** Where Stripe sends the person back after the card page. */
  returnUrl: string;
  /** True when this checkout adds a card to an existing trial (W-70). */
  isCardChange?: boolean;
  /** An active trial's end: the subscription's first payment waits for it (the trial is set at subscription creation). */
  trialEndAt?: string;
}

export interface CheckoutSession {
  /** The hosted page's URL. Pigeon's only involvement with the card. */
  url: string;
  sessionId: string;
  /** What the page shows before anything is paid (W-70). */
  display: {
    planName: string;
    seats: number;
    /** The monthly total, formatted "$145.00". */
    total: string;
    /** The date of the first payment, formatted "December 18". */
    firstPaymentDate: string;
  };
}

export interface CardOnFile {
  stripePaymentMethodId: string;
  brand: string;
  last4: string;
}

export interface AdapterInvoice {
  stripeInvoiceId: string;
  /** What Stripe actually charged, in cents — the only source of amounts (W-77). */
  amountCents: number;
  currency: string;
  status: 'paid' | 'open' | 'void' | 'uncollectible';
  periodStart: string;
  paidAt: string | null;
  hostedInvoiceUrl: string;
}

/** The subscription state Stripe holds, mirrored into Pigeon's tables. */
export interface AdapterSubscription {
  stripeSubscriptionId: string;
  status: 'trialing' | 'active' | 'past_due' | 'canceled';
  seats: number;
  /** The period's end, the day cancel runs to (W-75). */
  currentPeriodEnd: string;
  cancelAt: string | null;
}

/** What a completed hosted checkout carries back to the domain, in Pigeon's own shapes. */
export interface CompletedCheckout {
  organizationId: string;
  card: CardOnFile | null;
  /** The subscription the checkout created; null for a card-change session. */
  subscription: AdapterSubscription | null;
  /** The first invoice, when the checkout charged at once (W-77). */
  invoice: AdapterInvoice | null;
}

export interface BillingAdapter {
  /** Opens the hosted card page (W-70, W-80). Pigeon never sees the number. */
  createCheckoutSession(request: CheckoutSessionRequest): Promise<CheckoutSession>;
  /** Reads the card's brand and last four after checkout (W-70). */
  getCardOnFile(organizationId: string): Promise<CardOnFile | null>;
  /** Replaces the card; the next payment uses it (W-80). */
  updateCard(organizationId: string, stripePaymentMethodId: string): Promise<CardOnFile>;
  /** Every invoice Stripe has issued, oldest last (W-73). */
  listInvoices(organizationId: string): Promise<AdapterInvoice[]>;
  /** Retries a failed payment at once, after a card update (W-74). */
  retryPayment(organizationId: string): Promise<{ paid: boolean; invoice: AdapterInvoice | null }>;
  /** The subscription's state as Stripe holds it. */
  getSubscription(organizationId: string): Promise<AdapterSubscription | null>;
  /** Marks the subscription to end at the period's end (W-75). */
  cancelAtPeriodEnd(organizationId: string): Promise<AdapterSubscription>;
  /** Undoes a cancellation before the period ends (W-75). */
  resumeSubscription(organizationId: string): Promise<AdapterSubscription>;
  /**
   * Cancels the subscription now — the downgrade path's billing half: a
   * workspace Pigeon moves to Fledgling must stop billing at Stripe too,
   * not keep charging a subscription the local row no longer names (B-1).
   * Null when Stripe holds no live subscription to cancel (already canceled
   * by another path, or never created).
   */
  cancelSubscription(organizationId: string): Promise<AdapterSubscription | null>;
  /**
   * Moves the subscription to the given seat count (W-72): a join grows
   * the quantity Stripe bills. Null when no subscription exists — a trial
   * or Fledgling workspace has nothing to sync. Test mode only (W-77).
   */
  updateQuantity(organizationId: string, seats: number): Promise<AdapterSubscription | null>;
  /**
   * Reads back a hosted checkout the person has returned from, so the
   * billing page can finish the flow even when the webhook has not landed
   * yet. Null while the session is still open (then the webhook decides).
   */
  retrieveCheckoutSession(sessionId: string): Promise<CompletedCheckout | null>;
}
