/**
 * Stripe webhook events applied to Pigeon's billing state (decision 0006,
 * AGENTS.md "A webhook"): parse the event's shape, apply it in one
 * transaction with the event record, idempotently — Stripe replays. The
 * route handler (an edge, later package) verifies the signature and calls
 * applyBillingEvent; this module owns the meaning of each event.
 */
import type { AnyDb } from '@/data-access/types';
import { getCard, recordInvoice, updateSubscription } from '@/data-access/billing';
import { getEnv } from '@/env';
import { FLOCK_SEAT_PRICE_CENTS } from '@/integrations/billing/types';
import type { BillingAdapter, BillingEventType } from '@/integrations/billing/types';
import { ORGANIZATION_METADATA_KEY, readStripeWebhook } from '@/integrations/billing/stripe';
import type { EmailConnector } from '@/integrations/email/types';
import { createEmailConnector } from '@/integrations/email';
import { resolveAdapterMode } from '@/integrations/modes';
import { ReceiptEmail } from '@/emails/pigeon';
import { renderEmail } from '@/emails/render';
import { formatUsd } from './plans';
import { applyCompletedCheckout, ownerOf } from './service';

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
  /** The subscription a completed checkout created, in the adapter's shape. */
  subscription?: {
    stripeSubscriptionId: string;
    currentPeriodEnd: string;
    seats: number;
  } | null;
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
export async function applyBillingEvent(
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
      // The owner's receipt (W-73): from Pigeon's own address (Q-10),
      // amount exactly what Stripe charged (W-77). It fires once per
      // invoice — a Stripe replay re-lands on the same invoice row, and
      // nobody wants the same receipt twice.
      if (created && email) {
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
    case 'customer.subscription.updated': {
      // The card and plan screens read Pigeon's own tables; this event only
      // confirms state the service already wrote. Nothing to apply.
      return { eventId: event.id, applied: false };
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
                status: 'active',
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

/** The owner's receipt email (W-73): "Your Pigeon receipt for <date>", from Pigeon's own address (Q-10), amount exactly what Stripe charged (W-77). */
async function sendOwnerReceipt(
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

/** Stripe's invoice payload, the fields this mapping reads. */
interface StripeInvoicePayload {
  id?: string;
  amount_paid?: number;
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
  current_period_end?: number;
  items?: { data?: Array<{ quantity?: number | null }> };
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
      const session = body as { id?: string };
      if (!session.id) throw new Error(`Checkout event ${envelope.id} carries no session id`);
      const checkout = await billing.retrieveCheckoutSession(session.id);
      if (!checkout) return { eventId: envelope.id, applied: false };
      await applyCompletedCheckout(db, checkout);
      return { eventId: envelope.id, applied: true };
    }
    case 'invoice.paid':
    case 'invoice.payment_failed': {
      if (!body.id || body.amount_paid === undefined) {
        throw new Error(`Invoice event ${envelope.id} carries no invoice`);
      }
      return applyBillingEvent(
        db,
        {
          id: envelope.id,
          type: envelope.type === 'invoice.paid' ? 'invoice.paid' : 'invoice.payment_failed',
          organizationId,
          stripeInvoiceId: body.id,
          amountCents: body.amount_paid,
          currency: body.currency ?? 'usd',
          status: envelope.type === 'invoice.paid' ? 'paid' : 'open',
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
      return applyBillingEvent(db, {
        id: envelope.id,
        type: 'customer.subscription.updated',
        organizationId,
      });
    }
    default: {
      // Stripe sends more event types than Pigeon subscribes to: confirm
      // receipt so it does not retry, without applying anything.
      return { eventId: envelope.id, applied: false };
    }
  }
}
