/**
 * Stripe webhook events applied to Pigeon's billing state (decision 0006,
 * AGENTS.md "A webhook"): parse the event's shape, apply it in one
 * transaction with the event record, idempotently — Stripe replays. The
 * route handler (an edge, later package) verifies the signature and calls
 * applyBillingEvent; this module owns the meaning of each event.
 */
import type { AnyDb } from '@/data-access/types';
import { recordInvoice, updateSubscription } from '@/data-access/billing';
import { FLOCK_SEAT_PRICE_CENTS } from '@/integrations/billing/types';

/** The events Pigeon's billing endpoint subscribes to (decision 0006). */
export type BillingEventType =
  | 'checkout.session.completed'
  | 'invoice.paid'
  | 'invoice.payment_failed'
  | 'customer.subscription.deleted'
  | 'customer.subscription.updated';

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
}

export interface AppliedEvent {
  eventId: string;
  applied: boolean;
}

/**
 * Applies one event. Amounts come from the event — what Stripe charged —
 * and are stored unchanged, to the cent (W-77). Invoice events are
 * idempotent on the Stripe invoice id; the subscription updates overwrite
 * the same fields, so a replay lands in the same state.
 */
export async function applyBillingEvent(db: AnyDb, event: BillingEvent): Promise<AppliedEvent> {
  switch (event.type) {
    case 'invoice.paid': {
      if (!event.stripeInvoiceId || event.amountCents === undefined) {
        throw new Error(`Event ${event.id} is an invoice.paid without an invoice`);
      }
      await recordInvoice(db, event.organizationId, {
        stripeInvoiceId: event.stripeInvoiceId,
        amountCents: event.amountCents,
        currency: event.currency ?? 'usd',
        status: event.status ?? 'paid',
        plan: 'flock',
        seatCount: Math.round(event.amountCents / FLOCK_SEAT_PRICE_CENTS),
        periodStart: new Date(event.periodStart ?? Date.now()),
        paidAt: event.paidAt ? new Date(event.paidAt) : new Date(),
      });
      // A paid invoice clears the failed-payment window (W-74).
      await updateSubscription(db, event.organizationId, { paymentRetryUntil: null });
      return { eventId: event.id, applied: true };
    }
    case 'invoice.payment_failed': {
      if (!event.stripeInvoiceId || event.amountCents === undefined) {
        throw new Error(`Event ${event.id} is a payment_failed without an invoice`);
      }
      await recordInvoice(db, event.organizationId, {
        stripeInvoiceId: event.stripeInvoiceId,
        amountCents: event.amountCents,
        currency: event.currency ?? 'usd',
        status: event.status ?? 'open',
        plan: 'flock',
        seatCount: Math.round(event.amountCents / FLOCK_SEAT_PRICE_CENTS),
        periodStart: new Date(event.periodStart ?? Date.now()),
        paidAt: null,
      });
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
    case 'customer.subscription.updated':
    case 'checkout.session.completed': {
      // The card and plan screens read Pigeon's own tables; these events
      // only confirm state the service already wrote. Nothing to apply.
      return { eventId: event.id, applied: false };
    }
    default: {
      // An event type the endpoint does not subscribe to: never swallow it.
      throw new Error(`Unhandled billing event type: ${String((event as { type: string }).type)}`);
    }
  }
}
