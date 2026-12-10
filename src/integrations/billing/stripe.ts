/**
 * The real Stripe Billing adapter (decision 0006): Pigeon as the merchant,
 * test mode only — the key the connector hands in is checked to be an
 * sk_test_ key here as well, so a live key can never reach the SDK even if
 * a future caller bypasses env validation (W-77). Pigeon never sees a card
 * number: card entry happens on Stripe's hosted page and every card this
 * adapter returns is brand plus last four, read back from Stripe.
 */
import Stripe from 'stripe';

import { formatUsd } from '@/core/shared/money';

import type {
  AdapterInvoice,
  AdapterSubscription,
  BillingAdapter,
  CardOnFile,
  CheckoutSession,
  CheckoutSessionRequest,
  CompletedCheckout,
} from './types';
import { FLOCK_SEAT_PRICE_CENTS } from './types';

/** Flock's recurring price in the Stripe test catalog ($29 per seat a month). */
// The Flock price the subscription checkout charges (test-mode catalog).
export const FLOCK_TEST_PRICE_ID = 'price_1UkUDXDBNSI4qYQQVXbhMY45';

/**
 * The hosted page's monthly total (W-70, W-77): the same "$145.00" words the
 * type contract documents and the emulated double shows, through the one
 * money formatter. Exported pure so tests can pin the contract without the
 * Stripe SDK. @public — the adapter's own checkout display path.
 */
export function checkoutDisplayTotal(seats: number): string {
  return formatUsd(seats * FLOCK_SEAT_PRICE_CENTS);
}

/** The metadata key every Stripe object this adapter creates carries, so the webhook can scope events to a workspace. */
export const ORGANIZATION_METADATA_KEY = 'organizationId';

class StripeBillingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StripeBillingError';
  }
}

/** A live key never constructs the adapter (decision 0006, W-77). */
function assertTestKey(secretKey: string): void {
  if (!secretKey.startsWith('sk_test_')) {
    throw new StripeBillingError(
      'Pigeon billing runs Stripe test mode only (decision 0006); refusing a non-test key.',
    );
  }
}

/** "December 18" — the hosted page's first-payment day, computed the way Stripe bills. */
function firstPaymentDate(): string {
  const in30 = new Date();
  in30.setUTCDate(in30.getUTCDate() + 30);
  return in30.toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
}

/** What a wallet payment method shows for digits it does not carry. */
const MASKED_LAST4 = '····';

function cardOf(
  paymentMethod: Stripe.PaymentMethod | string | null | undefined,
): CardOnFile | null {
  if (!paymentMethod || typeof paymentMethod === 'string') return null;
  if (paymentMethod.card) {
    return {
      stripePaymentMethodId: paymentMethod.id,
      brand: paymentMethod.card.brand,
      last4: paymentMethod.card.last4,
    };
  }
  // A Link wallet payment method carries no digits of its own — the card
  // the wallet holds is Stripe's to know. Dropping it here silently
  // swallowed completed checkouts (the T9 re-walk defect: the return
  // landed on /billing with no card row and no error), so record the
  // method honestly: Billing reads "Link".
  if (paymentMethod.link) {
    return {
      stripePaymentMethodId: paymentMethod.id,
      brand: 'Link',
      last4: MASKED_LAST4,
    };
  }
  // Any other payment method type is not something Pigeon can show or
  // charge honestly — fail visibly instead of pretending no card exists.
  throw new StripeBillingError(
    `Payment method ${paymentMethod.id} has type "${paymentMethod.type}", which Pigeon cannot show on Billing.`,
  );
}

function invoiceOf(stripeInvoice: Stripe.Invoice): AdapterInvoice {
  return {
    stripeInvoiceId: stripeInvoice.id,
    // What Stripe actually charged, stored unchanged downstream (W-77).
    amountCents: stripeInvoice.amount_paid,
    currency: stripeInvoice.currency,
    status: stripeInvoice.status as AdapterInvoice['status'],
    periodStart: new Date(stripeInvoice.created * 1000).toISOString(),
    paidAt:
      stripeInvoice.status_transitions.paid_at !== null
        ? new Date(stripeInvoice.status_transitions.paid_at * 1000).toISOString()
        : null,
    hostedInvoiceUrl: stripeInvoice.hosted_invoice_url ?? '',
  };
}

function subscriptionOf(stripeSubscription: Stripe.Subscription): AdapterSubscription {
  // The SDK's subscription type is a union on status; every variant the
  // billing domain can act on carries the same item fields. The period's
  // end lives on the subscription item in this API version, not on the
  // subscription itself.
  const item = stripeSubscription.items.data[0];
  if (item === undefined) {
    throw new StripeBillingError(
      `Subscription ${stripeSubscription.id} has no items; Pigeon cannot read its seats.`,
    );
  }
  return {
    stripeSubscriptionId: stripeSubscription.id,
    status: stripeSubscription.status as AdapterSubscription['status'],
    seats: item.quantity ?? 1,
    currentPeriodEnd: new Date(item.current_period_end * 1000).toISOString(),
    cancelAt:
      stripeSubscription.cancel_at !== null
        ? new Date(stripeSubscription.cancel_at * 1000).toISOString()
        : null,
  };
}

/** A verified Stripe webhook delivery: the raw event's id, type and payload object. */
export interface StripeWebhookEnvelope {
  id: string;
  type: string;
  data: unknown;
}

/** Verifies Stripe's signature before an event's body is trusted (the webhook route's first job). */
export function readStripeWebhook(
  payload: string,
  signature: string,
  secret: string,
): StripeWebhookEnvelope {
  const event = Stripe.webhooks.constructEvent(payload, signature, secret);
  return { id: event.id, type: event.type, data: event.data.object as unknown };
}

/**
 * Whether the delivery failed signature verification (OD10-02): the route
 * answers 400 — Stripe does not retry what nobody signed — and every other
 * failure stays a 500 so a real event is not lost.
 */
export function isStripeSignatureError(error: unknown): boolean {
  return error instanceof Stripe.errors.StripeSignatureVerificationError;
}

export function createStripeBillingConnector(secretKey: string): BillingAdapter {
  assertTestKey(secretKey);
  const stripe = new Stripe(secretKey);

  /** The customer a workspace bills through, found by its metadata (created on first checkout). */
  async function customerFor(organizationId: string): Promise<Stripe.Customer | null> {
    const found = await stripe.customers.search({
      query: `metadata["${ORGANIZATION_METADATA_KEY}"]:"${organizationId}"`,
    });
    return found.data[0] ?? null;
  }

  return {
    async createCheckoutSession(request: CheckoutSessionRequest): Promise<CheckoutSession> {
      let customer = await customerFor(request.organizationId);
      customer ??= await stripe.customers.create({
        email: request.ownerEmail,
        name: request.workspaceName,
        metadata: { [ORGANIZATION_METADATA_KEY]: request.organizationId },
      });

      // A card change on an existing subscription saves the next card in
      // setup mode; every other checkout starts (or restarts) the Flock
      // subscription with the seats the session asked for (W-70).
      const isCardChange = request.isCardChange === true;
      const session = await stripe.checkout.sessions.create({
        mode: isCardChange ? 'setup' : 'subscription',
        customer: customer.id,
        ...(isCardChange
          ? // A setup session binds its saved card to a currency up front —
            // the subscription mode takes its currency from the price.
            { currency: 'usd' }
          : {
              line_items: [{ price: FLOCK_TEST_PRICE_ID, quantity: request.seats }],
              subscription_data: {
                metadata: { [ORGANIZATION_METADATA_KEY]: request.organizationId },
                ...(request.trialEndAt
                  ? { trial_end: Math.floor(new Date(request.trialEndAt).getTime() / 1000) }
                  : {}),
              },
            }),
        client_reference_id: request.organizationId,
        metadata: { [ORGANIZATION_METADATA_KEY]: request.organizationId },
        success_url: `${request.returnUrl}?event=${isCardChange ? 'card_changed' : 'card_added'}&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: request.returnUrl,
      });
      if (session.url === null) {
        throw new StripeBillingError(
          'Stripe returned a checkout session without a hosted page URL.',
        );
      }
      return {
        url: session.url,
        sessionId: session.id,
        display: {
          planName: 'Flock',
          seats: request.seats,
          total: checkoutDisplayTotal(request.seats),
          firstPaymentDate: firstPaymentDate(),
        },
      };
    },

    async getCardOnFile(organizationId): Promise<CardOnFile | null> {
      const customer = await customerFor(organizationId);
      if (!customer || customer.invoice_settings.default_payment_method === null) return null;
      const paymentMethod = await stripe.paymentMethods.retrieve(
        String(customer.invoice_settings.default_payment_method),
      );
      return cardOf(paymentMethod);
    },

    async updateCard(organizationId, stripePaymentMethodId): Promise<CardOnFile> {
      const customer = await customerFor(organizationId);
      if (!customer) {
        throw new StripeBillingError(`No Stripe customer for workspace ${organizationId}.`);
      }
      const paymentMethod = await stripe.paymentMethods.retrieve(stripePaymentMethodId);
      await stripe.customers.update(customer.id, {
        invoice_settings: { default_payment_method: stripePaymentMethodId },
      });
      const card = cardOf(paymentMethod);
      if (!card) {
        throw new StripeBillingError(`Payment method ${stripePaymentMethodId} is not a card.`);
      }
      return card;
    },

    async listInvoices(organizationId): Promise<AdapterInvoice[]> {
      const customer = await customerFor(organizationId);
      if (!customer) return [];
      const listed = await stripe.invoices.list({ customer: customer.id, limit: 100 });
      return listed.data.map(invoiceOf);
    },

    async retryPayment(organizationId): Promise<{ paid: boolean; invoice: AdapterInvoice | null }> {
      const customer = await customerFor(organizationId);
      if (!customer) return { paid: false, invoice: null };
      const open = await stripe.invoices.list({
        customer: customer.id,
        status: 'open',
        limit: 1,
      });
      const unpaid = open.data[0];
      if (!unpaid) return { paid: false, invoice: null };
      try {
        const paid = await stripe.invoices.pay(unpaid.id);
        return { paid: paid.status === 'paid', invoice: invoiceOf(paid) };
      } catch (error) {
        // A declined card is an outcome, not a crash (W-74): the domain
        // records the failure and keeps retrying. Declines surface as
        // StripeCardError; StripeInvalidRequestError covers the
        // not-chargeable states the same retry treats as "still open".
        // Every other Stripe error (auth, API, rate limit) is not an
        // outcome — it propagates and the caller retries.
        if (
          error instanceof Stripe.errors.StripeCardError ||
          error instanceof Stripe.errors.StripeInvalidRequestError
        ) {
          return { paid: false, invoice: invoiceOf(unpaid) };
        }
        throw error;
      }
    },

    async getSubscription(organizationId): Promise<AdapterSubscription | null> {
      const customer = await customerFor(organizationId);
      if (!customer) return null;
      const listed = await stripe.subscriptions.list({ customer: customer.id, limit: 1 });
      const active = listed.data[0];
      return active ? subscriptionOf(active) : null;
    },

    async cancelAtPeriodEnd(organizationId): Promise<AdapterSubscription> {
      const current = await this.getSubscription(organizationId);
      if (!current) {
        throw new StripeBillingError(`No Stripe subscription for workspace ${organizationId}.`);
      }
      const updated = await stripe.subscriptions.update(current.stripeSubscriptionId, {
        cancel_at_period_end: true,
      });
      return subscriptionOf(updated);
    },

    async resumeSubscription(organizationId): Promise<AdapterSubscription> {
      const current = await this.getSubscription(organizationId);
      if (!current) {
        throw new StripeBillingError(`No Stripe subscription for workspace ${organizationId}.`);
      }
      const updated = await stripe.subscriptions.update(current.stripeSubscriptionId, {
        cancel_at_period_end: false,
      });
      return subscriptionOf(updated);
    },

    async cancelSubscription(organizationId): Promise<AdapterSubscription | null> {
      const customer = await customerFor(organizationId);
      if (!customer) return null;
      const listed = await stripe.subscriptions.list({ customer: customer.id, limit: 1 });
      const current = listed.data[0];
      // Nothing live to cancel — Stripe already ended it (a cancellation
      // that ran out, or a subscription.deleted Pigeon processed first).
      if (!current || current.status === 'canceled') return null;
      return subscriptionOf(await stripe.subscriptions.cancel(current.id));
    },

    async updateQuantity(organizationId, seats): Promise<AdapterSubscription | null> {
      const current = await this.getSubscription(organizationId);
      if (!current) return null;
      // The item id rides the subscription list (this API version keeps it
      // off the adapter's own shape); the quantity move is what makes the
      // NEXT invoice charge the new seat count (W-72) — no money moves
      // now (W-77).
      const customer = await customerFor(organizationId);
      if (!customer) return null;
      const listed = await stripe.subscriptions.list({ customer: customer.id, limit: 1 });
      const item = listed.data[0]?.items.data[0];
      if (item === undefined) {
        throw new StripeBillingError(
          `Subscription ${current.stripeSubscriptionId} has no items; Pigeon cannot set its seats.`,
        );
      }
      const updated = await stripe.subscriptions.update(current.stripeSubscriptionId, {
        items: [{ id: item.id, quantity: seats }],
      });
      return subscriptionOf(updated);
    },

    async retrieveCheckoutSession(sessionId): Promise<CompletedCheckout | null> {
      const session = await stripe.checkout.sessions.retrieve(sessionId, {
        expand: ['subscription.default_payment_method', 'setup_intent.payment_method'],
      });
      if (session.status !== 'complete') return null;
      const organizationId =
        session.metadata?.[ORGANIZATION_METADATA_KEY] ?? session.client_reference_id;
      if (!organizationId) {
        throw new StripeBillingError(
          `Checkout session ${sessionId} carries no workspace reference.`,
        );
      }
      // A completed setup session is a card change (W-80): the card it
      // collected must become the customer's default — what the next
      // invoice charges and what the Billing screen reads back. Stripe
      // attaches the payment method but never sets the default itself,
      // so the adapter applies it here, the same reconciliation seam the
      // emulated double uses: reading a session back completes it,
      // idempotently, whoever lands first (the /billing return or the
      // webhook).
      if (session.mode === 'setup') {
        const setupIntent = session.setup_intent;
        if (!setupIntent || typeof setupIntent === 'string') return null;
        if (setupIntent.status !== 'succeeded') return null;
        const paymentMethod = setupIntent.payment_method;
        if (!paymentMethod || typeof paymentMethod === 'string') return null;
        const card = cardOf(paymentMethod);
        if (!card) return null;
        const customer = await stripe.customers.retrieve(String(session.customer));
        if (customer.deleted) return null;
        if (customer.invoice_settings.default_payment_method !== paymentMethod.id) {
          await stripe.customers.update(customer.id, {
            invoice_settings: { default_payment_method: paymentMethod.id },
          });
        }
        return { organizationId, card, subscription: null, invoice: null };
      }
      let card: CardOnFile | null = null;
      let subscription: AdapterSubscription | null = null;
      let invoice: AdapterInvoice | null = null;
      const expanded = session.subscription;
      if (expanded && typeof expanded !== 'string') {
        subscription = subscriptionOf(expanded);
        card = cardOf(expanded.default_payment_method);
        const latest = expanded.latest_invoice;
        if (latest && typeof latest !== 'string') invoice = invoiceOf(latest);
      }
      if (!card) {
        const customer = await customerFor(organizationId);
        if (customer && customer.invoice_settings.default_payment_method !== null) {
          const paymentMethod = await stripe.paymentMethods.retrieve(
            String(customer.invoice_settings.default_payment_method),
          );
          card = cardOf(paymentMethod);
        }
      }
      return { organizationId, card, subscription, invoice };
    },
  };
}
