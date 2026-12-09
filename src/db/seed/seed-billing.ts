/**
 * The Bird Seed builder's billing domain (Q-6): the workspace's own
 * subscription, its payment card and the paid invoices the Billing page
 * draws. Split out of seedWorkspace.ts per the audit's oversized-modules
 * table; the section body is the builder's original lines, verbatim.
 */
import { invoice, paymentCard, subscription } from '@/db/schema/billing';
import { SUBSCRIPTION } from './data';
import { at, onDay, ORGANIZATION_ID } from './helpers';
import type { AnyDb } from '@/data-access/types';

/** The billing write-out: subscription, card, invoices. */
export async function writeOutBilling(db: AnyDb): Promise<void> {
  // The workspace's own subscription (billing page).
  await db.insert(subscription).values({
    id: 'sub-birdseed',
    organizationId: ORGANIZATION_ID,
    plan: SUBSCRIPTION.plan,
    seatCount: SUBSCRIPTION.seatCount,
    // On the paid plans both limits mean unlimited; metering only gates Fledgling.
    seatLimit: 0,
    conversationLimit: 0,
    conversationsUsed: 0,
    conversationsResetAt: onDay('2026-12-01', 0, 0),
    priceCents: SUBSCRIPTION.priceCents,
    currentPeriodEnd: at(`${SUBSCRIPTION.currentPeriodEnd}T00:00:00Z`),
    createdAt: onDay('2026-03-18', 0, 0),
  });
  await db.insert(paymentCard).values({
    id: 'card-birdseed',
    organizationId: ORGANIZATION_ID,
    stripePaymentMethodId: 'pm_demo_visa_4242',
    brand: SUBSCRIPTION.card.brand,
    last4: SUBSCRIPTION.card.last4,
  });
  await db.insert(invoice).values(
    SUBSCRIPTION.invoices.map((inv): typeof invoice.$inferInsert => ({
      id: `inv-${inv.date}`,
      organizationId: ORGANIZATION_ID,
      stripeInvoiceId: `in_demo_${inv.date.replace(/-/g, '')}`,
      amountCents: SUBSCRIPTION.priceCents,
      status: 'paid',
      plan: SUBSCRIPTION.plan,
      seatCount: SUBSCRIPTION.seatCount,
      cardBrand: SUBSCRIPTION.card.brand,
      cardLast4: SUBSCRIPTION.card.last4,
      billedToUserId: 'usr-wren',
      periodStart: new Date(at(`${inv.date}T00:00:00Z`).getTime() - 30 * 24 * 60 * 60 * 1000),
      paidAt: at(`${inv.date}T09:00:00Z`),
      createdAt: at(`${inv.date}T09:00:00Z`),
    })),
  );
}
