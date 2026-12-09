/**
 * Stripe webhook events applied to Pigeon's billing state (decision 0006,
 * AGENTS.md "A webhook"): parse the event's shape, apply it in one
 * transaction with the event record, idempotently — Stripe replays. The
 * route handler (an edge, later package) verifies the signature and calls
 * applyBillingEvent; this module owns the meaning of each event.
 */
import type { AnyDb } from '@/data-access/types';
import {
  getSubscription,
  recordBillingEvent,
  recordInvoice,
  settleInvoice,
  updateSubscription,
} from '@/data-access/billing';
import { getEnv } from '@/env';
import { FLOCK_SEAT_PRICE_CENTS } from '@/integrations/billing/types';
import type {
  AdapterSubscription,
  BillingAdapter,
  BillingEventType,
} from '@/integrations/billing/types';
import { ORGANIZATION_METADATA_KEY, readStripeWebhook } from '@/integrations/billing/stripe';
import type { EmailConnector } from '@/integrations/email/types';
import { createEmailConnector } from '@/integrations/email';
import { resolveAdapterMode } from '@/integrations/modes';
import { applyCompletedCheckout, ownerOf, recordPaymentFailure, sendOwnerReceipt } from './service';

export interface BillingEvent {
  /** Stripe's event id; replays carry the same id. */
  id: string;
  type: BillingEventType;
  organizationId: string;
  stripeInvoiceId?: string;
  /** What Stripe charged or tried to charge, in cents (W-77). */
  amountCents?: number;
  currency?: string;
  status?: 'paid' | 'open' | 'void' | 'uncollectible';
  periodStart?: string;
  paidAt?: string | null;
  seats?: number;
  /** A completed checkout's card, brand and last four only (W-70). */
  card?: { stripePaymentMethodId: string; brand: string; last4: string } | null;
  /**
   * The subscription a completed checkout created, in the adapter's shape.
   * `status` rides along so a trialing trial checkout lands on flock_trial,
   * not paid Flock (decision 0006: the trial is set at subscription creation).
   */
  subscription?: {
    stripeSubscriptionId: string;
    currentPeriodEnd: string;
    seats: number;
    status?: AdapterSubscription['status'];
  } | null;
  /**
   * The subscription state a `customer.subscription.updated` reports,
   * in Pigeon's shape: the id, Stripe's status, the seat quantity and
   * the period's end when the payload carries one (B-1).
   */
  subscriptionUpdate?: {
    id: string;
    status: AdapterSubscription['status'];
    seats: number;
    currentPeriodEnd?: string;
  };
}

export interface AppliedEvent {
  eventId: string;
  applied: boolean;
}

/**
 * Applies one event. Amounts come from the event — what Stripe charged —
 * and are stored unchanged, to the cent (W-77). The event record and the
 * apply share one transaction: the record's unique Stripe event id is the
 * replay lock (B-9) — a second delivery of the same event conflicts on
 * insert and applies nothing — and a failed apply rolls the record back,
 * so Stripe's retry lands clean. Invoice events are idempotent on the
 * Stripe invoice id as well; the subscription updates overwrite the same
 * fields, so even without the id a replay lands in the same state.
 */
export async function applyBillingEvent(
  db: AnyDb,
  event: BillingEvent,
  email?: EmailConnector,
): Promise<AppliedEvent> {
  return db.transaction(async (tx) => {
    const recorded = await recordBillingEvent(tx, {
      id: event.id,
      type: event.type,
      organizationId: event.organizationId,
    });
    if (!recorded) return { eventId: event.id, applied: false };
    return applyEventWithin(tx, event, email);
  });
}

/** The per-event meaning, applied inside the dedup transaction. */
async function applyEventWithin(
  db: AnyDb,
  event: BillingEvent,
  email?: EmailConnector,
): Promise<AppliedEvent> {
  switch (event.type) {
    case 'invoice.paid': {
      if (!event.stripeInvoiceId || event.amountCents === undefined) {
        throw new Error(`Event ${event.id} is an invoice.paid without an invoice`);
      }
      const owner = await ownerOf(db, event.organizationId);
      const { created } = await recordInvoice(db, event.organizationId, {
        stripeInvoiceId: event.stripeInvoiceId,
        amountCents: event.amountCents,
        currency: event.currency ?? 'usd',
        status: event.status ?? 'paid',
        plan: 'flock',
        seatCount: Math.max(
          1,
          event.seats ?? Math.round(event.amountCents / FLOCK_SEAT_PRICE_CENTS),
        ),
        periodStart: new Date(event.periodStart ?? Date.now()),
        paidAt: event.paidAt ? new Date(event.paidAt) : new Date(),
        billedToUserId: owner?.userId ?? null,
      });
      // A paid invoice clears the failed-payment window (W-74).
      await updateSubscription(db, event.organizationId, { paymentRetryUntil: null });
      // When the failure path already recorded this invoice open (W-74),
      // the insert above did nothing — settle the same row, so a retried
      // payment never leaves a paid invoice sitting open (B-3).
      const settled =
        created ||
        (await settleInvoice(
          db,
          event.organizationId,
          event.stripeInvoiceId,
          new Date(event.paidAt ?? Date.now()),
        ));
      // The owner's receipt (W-73): from Pigeon's own address (Q-10),
      // amount exactly what Stripe charged (W-77) — but only when there
      // was a charge: a $0 invoice (a coupon's plan) gets a row, never a
      // "$0.00 receipt" (B-8). It fires once per invoice — the dedup
      // above and the settled flag together mean a Stripe replay cannot
      // email the same receipt twice.
      if (settled && email && event.amountCents > 0) {
        await sendOwnerReceipt(db, email, event.organizationId, {
          amountCents: event.amountCents,
          periodStart: new Date(event.periodStart ?? Date.now()),
          seats: Math.max(1, event.seats ?? Math.round(event.amountCents / FLOCK_SEAT_PRICE_CENTS)),
        });
      }
      return { eventId: event.id, applied: true };
    }
    case 'invoice.payment_failed': {
      if (!event.stripeInvoiceId || event.amountCents === undefined) {
        throw new Error(`Event ${event.id} is a payment_failed without an invoice`);
      }
      // W-74's full path, reachable from the webhook at last (B-3): the
      // attempted amount to the cent (W-77), the open invoice row, the
      // 14-day retry window and the owner's failure email. The owner is
      // the email's only possible addressee: without one the event is
      // refused loudly so Stripe retries, never silently dropped.
      const owner = await ownerOf(db, event.organizationId);
      if (!owner) {
        throw new Error(
          `Event ${event.id} names workspace ${event.organizationId}, which has no owner to notify.`,
        );
      }
      await recordPaymentFailure(
        db,
        email ?? defaultEmailConnector(),
        event.organizationId,
        {
          ownerEmail: owner.email,
          workspaceName: owner.workspaceName,
          returnUrl: `${getEnv().appUrl}/billing`,
        },
        {
          stripeInvoiceId: event.stripeInvoiceId,
          amountCents: event.amountCents,
          currency: event.currency ?? 'usd',
          status: event.status ?? 'open',
          periodStart: event.periodStart ?? new Date().toISOString(),
          paidAt: null,
          hostedInvoiceUrl: '',
        },
        // The window opens on the invoice's own day (the event's period
        // start), not the processing clock — a replayed or late-delivered
        // event must not extend or shift the 14 days (W-74).
        new Date(event.periodStart ?? Date.now()),
      );
      return { eventId: event.id, applied: true };
    }
    case 'customer.subscription.deleted': {
      // Stripe says the subscription is over: run the downgrade (W-71/W-75).
      await updateSubscription(db, event.organizationId, {
        plan: 'fledgling',
        seatLimit: 2,
        conversationLimit: 100,
        cancelAt: null,
        paymentRetryUntil: null,
        stripeSubscriptionId: null,
      });
      return { eventId: event.id, applied: true };
    }
    case 'customer.subscription.updated': {
      // B-1: this event is the trial-with-card conversion. When Stripe
      // moves a subscription Pigeon tracks from trialing to active (the
      // trial ran out, the stored card was charged), the row must follow
      // to paid Flock — or the trial cron downgrades a workspace Stripe
      // keeps billing. An event naming no subscription Pigeon's row
      // tracks (or one still trialing — the checkout path wrote that
      // state) confirms receipt without applying anything.
      const update = event.subscriptionUpdate;
      const row = update ? await getSubscription(db, event.organizationId) : undefined;
      if (!update || !row || row.stripeSubscriptionId !== update.id) {
        return { eventId: event.id, applied: false };
      }
      if (update.status !== 'active') {
        return { eventId: event.id, applied: false };
      }
      await updateSubscription(db, event.organizationId, {
        plan: 'flock',
        currentPeriodEnd: update.currentPeriodEnd
          ? new Date(update.currentPeriodEnd)
          : row.currentPeriodEnd,
        seatCount: Math.max(1, update.seats),
      });
      return { eventId: event.id, applied: true };
    }
    case 'checkout.session.completed': {
      // The hosted page's completion (W-70): the route reads the completed
      // session back through the adapter and hands it here. Nothing to do
      // when the caller had no session body (an unresolvable event) beyond
      // confirming receipt.
      if (event.card || event.subscription) {
        await applyCompletedCheckout(db, {
          organizationId: event.organizationId,
          card: event.card ?? null,
          subscription: event.subscription
            ? {
                stripeSubscriptionId: event.subscription.stripeSubscriptionId,
                // A trialing subscription means the trial is still running
                // (decision 0006) — the event carries the real status so a
                // trial checkout does not become paid Flock on arrival.
                status: event.subscription.status ?? 'active',
                seats: event.subscription.seats,
                currentPeriodEnd: event.subscription.currentPeriodEnd,
                cancelAt: null,
              }
            : null,
          invoice:
            event.stripeInvoiceId && event.amountCents !== undefined
              ? {
                  stripeInvoiceId: event.stripeInvoiceId,
                  amountCents: event.amountCents,
                  currency: event.currency ?? 'usd',
                  status: event.status ?? 'paid',
                  periodStart: event.periodStart ?? new Date().toISOString(),
                  paidAt: event.paidAt ?? null,
                  hostedInvoiceUrl: '',
                }
              : null,
        });
      }
      return { eventId: event.id, applied: true };
    }
    default: {
      // An event type the endpoint does not subscribe to: never swallow it.
      throw new Error(`Unhandled billing event type: ${String((event as { type: string }).type)}`);
    }
  }
}

/** Stripe's invoice payload, the fields this mapping reads. */
interface StripeInvoicePayload {
  id?: string;
  amount_paid?: number;
  /** What a failed invoice tried to charge (nothing was paid: amount_paid is 0). */
  amount_due?: number;
  currency?: string;
  status?: string | null;
  created?: number;
  status_transitions?: { paid_at?: number | null };
  subscription_details?: { metadata?: Record<string, string> | null } | null;
  metadata?: Record<string, string> | null;
}

/** Stripe's subscription payload, the fields this mapping reads. */
interface StripeSubscriptionPayload {
  id?: string;
  status?: string;
  current_period_end?: number;
  items?: {
    data?: Array<{ quantity?: number | null; current_period_end?: number | null }>;
  };
  metadata?: Record<string, string> | null;
}

function workspaceOf(metadata: Record<string, string> | null | undefined): string | null {
  return metadata?.[ORGANIZATION_METADATA_KEY] ?? null;
}

/**
 * The email connector a webhook run uses when no test supplies one — the
 * same mode resolution the billing schedules use.
 */
function defaultEmailConnector(): EmailConnector {
  return createEmailConnector(resolveAdapterMode(getEnv()));
}

/**
 * Verifies the delivery's signature against STRIPE_WEBHOOK_SECRET and
 * applies the events the endpoint subscribes to. The checkout completion
 * is read back through the adapter, so the domain applies the same state
 * the /billing return path does — whoever lands first, never twice.
 */
export async function applyStripeWebhook(
  db: AnyDb,
  billing: BillingAdapter,
  webhookSecret: string,
  payload: string,
  signature: string,
  email: EmailConnector = defaultEmailConnector(),
): Promise<AppliedEvent> {
  const envelope = readStripeWebhook(payload, signature, webhookSecret);
  const body = envelope.data as StripeInvoicePayload & StripeSubscriptionPayload;
  const organizationId =
    workspaceOf(body.subscription_details?.metadata) ?? workspaceOf(body.metadata);
  if (!organizationId) {
    // Not Pigeon's event (another integration's webhook on the same
    // account): confirm receipt without applying anything.
    return { eventId: envelope.id, applied: false };
  }
  switch (envelope.type) {
    case 'checkout.session.completed': {
      // The hosted page's completion (W-70): the route reads the completed
      // session back through the adapter, then applies it through the same
      // dedup'd path as every event (B-9) — a replayed checkout re-ran the
      // subscription write before the event record existed.
      const session = body as { id?: string };
      if (!session.id) throw new Error(`Checkout event ${envelope.id} carries no session id`);
      const checkout = await billing.retrieveCheckoutSession(session.id);
      if (!checkout) return { eventId: envelope.id, applied: false };
      return applyBillingEvent(
        db,
        {
          id: envelope.id,
          type: 'checkout.session.completed',
          organizationId: checkout.organizationId,
          card: checkout.card,
          subscription: checkout.subscription
            ? {
                stripeSubscriptionId: checkout.subscription.stripeSubscriptionId,
                currentPeriodEnd: checkout.subscription.currentPeriodEnd,
                seats: checkout.subscription.seats,
                status: checkout.subscription.status,
              }
            : null,
          stripeInvoiceId: checkout.invoice?.stripeInvoiceId,
          amountCents: checkout.invoice?.amountCents,
          currency: checkout.invoice?.currency,
          status: checkout.invoice?.status,
          periodStart: checkout.invoice?.periodStart,
          paidAt: checkout.invoice?.paidAt ?? null,
        },
        email,
      );
    }
    case 'invoice.paid':
    case 'invoice.payment_failed': {
      if (!body.id || body.amount_paid === undefined) {
        throw new Error(`Invoice event ${envelope.id} carries no invoice`);
      }
      const failed = envelope.type === 'invoice.payment_failed';
      return applyBillingEvent(
        db,
        {
          id: envelope.id,
          type: failed ? 'invoice.payment_failed' : 'invoice.paid',
          organizationId,
          stripeInvoiceId: body.id,
          // A failed invoice paid nothing — amount_paid is 0 — so the
          // attempted amount is amount_due (W-77: "tried to charge", B-3).
          amountCents: failed ? (body.amount_due ?? body.amount_paid) : body.amount_paid,
          currency: body.currency ?? 'usd',
          status: failed ? 'open' : 'paid',
          periodStart: body.created ? new Date(body.created * 1000).toISOString() : undefined,
          paidAt:
            envelope.type === 'invoice.paid' && body.status_transitions?.paid_at
              ? new Date(body.status_transitions.paid_at * 1000).toISOString()
              : null,
        },
        email,
      );
    }
    case 'customer.subscription.deleted': {
      return applyBillingEvent(db, {
        id: envelope.id,
        type: 'customer.subscription.deleted',
        organizationId,
      });
    }
    case 'customer.subscription.updated': {
      // The payload IS the subscription: map the fields the conversion
      // reads (B-1) — the id, the status, the seat quantity and the
      // period's end when this API version carries it on the item.
      if (!body.id) throw new Error(`Subscription event ${envelope.id} carries no subscription id`);
      const item = body.items?.data?.[0];
      return applyBillingEvent(db, {
        id: envelope.id,
        type: 'customer.subscription.updated',
        organizationId,
        subscriptionUpdate: {
          id: body.id,
          status: (body.status ?? 'active') as AdapterSubscription['status'],
          seats: item?.quantity ?? 1,
          currentPeriodEnd: item?.current_period_end
            ? new Date(item.current_period_end * 1000).toISOString()
            : undefined,
        },
      });
    }
    default: {
      // Stripe sends more event types than Pigeon subscribes to: confirm
      // receipt so it does not retry, without applying anything.
      return { eventId: envelope.id, applied: false };
    }
  }
}
