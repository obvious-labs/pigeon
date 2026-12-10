import { createHmac } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { applyBillingEvent, applyStripeWebhook } from './webhook-events';
import { completeCardCheckout, startTrial } from './service';
import { getCard, getSubscription, listInvoices } from '@/data-access/billing';
import { member, organization, user } from '@/db/schema';
import { createBillingConnector } from '@/integrations/billing';
import type { BillingAdapter, CompletedCheckout } from '@/integrations/billing/types';
import { buildMember, buildOrganization, buildUser } from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import { createBillingDouble } from '@/emulated/billing-double';
import { createEmailDouble, type EmailDouble } from '@/emulated/email-double';

const WEBHOOK_SECRET = 'whsec_test_pigeon';

/** The mapper takes the secret (the route owns the env read), so tests
 *  sign and verify with their own known secret. */
function applyWebhook(
  db: Parameters<typeof applyStripeWebhook>[0],
  billing: Parameters<typeof applyStripeWebhook>[1],
  payload: string,
  signature: string,
  email?: Parameters<typeof applyStripeWebhook>[5],
) {
  return applyStripeWebhook(db, billing, WEBHOOK_SECRET, payload, signature, email);
}

/** The signature header Stripe sends, built the way Stripe docs specify it.
 *  The timestamp must be fresh — constructEvent enforces its tolerance. */
function stripeSignature(payload: string): string {
  const timestamp = Math.floor(Date.now() / 1000);
  const mac = createHmac('sha256', WEBHOOK_SECRET).update(`${timestamp}.${payload}`).digest('hex');
  return `t=${timestamp},v1=${mac}`;
}

function signedEvent(
  id: string,
  type: string,
  data: unknown,
): { payload: string; signature: string } {
  const payload = JSON.stringify({ id, object: 'event', type, data: { object: data } });
  return { payload, signature: stripeSignature(payload) };
}

const OWNER_EMAIL = 'wren@birdseed.example';

describe('Stripe webhook events over PGlite with the emulated providers', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let billing: BillingAdapter;
  let email: EmailDouble;
  let orgId: string;

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  beforeEach(async () => {
    await truncateAll(db);
    billing = createBillingConnector('emulated', createBillingDouble());
    email = createEmailDouble();
    const orgs = await db.insert(organization).values(buildOrganization()).returning();
    orgId = orgs[0]!.id;
    const users = await db
      .insert(user)
      .values(buildUser({ email: OWNER_EMAIL }))
      .returning();
    await db
      .insert(member)
      .values(buildMember({ organizationId: orgId, userId: users[0]!.id, role: 'owner' }));
  });

  afterAll(async () => {
    await client.close();
  });

  /** A paid Flock invoice's payload, the fields the mapper reads. */
  function paidInvoiceEvent(id: string, eventId: string, amountCents: number) {
    return signedEvent(eventId, 'invoice.paid', {
      id,
      amount_paid: amountCents,
      currency: 'usd',
      created: 1765291200, // 2026-12-09 12:00:00 UTC
      status_transitions: { paid_at: 1765291200 },
      metadata: { organizationId: orgId },
    });
  }

  describe('checkout.session.completed (W-70)', () => {
    /** The session a hosted checkout finished, read back through the adapter. */
    function checkoutOf(): CompletedCheckout {
      return {
        organizationId: orgId,
        card: { stripePaymentMethodId: 'pm_double_visa', brand: 'Visa', last4: '4242' },
        subscription: {
          stripeSubscriptionId: 'sub_test_123',
          status: 'active',
          seats: 3,
          currentPeriodEnd: '2027-01-08T12:00:00Z',
          cancelAt: null,
        },
        invoice: {
          stripeInvoiceId: 'in_test_first',
          amountCents: 8700,
          currency: 'usd',
          status: 'paid',
          periodStart: '2026-12-09T12:00:00Z',
          paidAt: '2026-12-09T12:00:00Z',
          hostedInvoiceUrl: 'https://invoice.test/first',
        },
      };
    }

    it('applies the completed checkout — card, plan and seats, whatever the return path missed', async () => {
      const { payload, signature } = signedEvent('evt_checkout_1', 'checkout.session.completed', {
        id: 'cs_test_123',
        metadata: { organizationId: orgId },
      });
      const webhookBilling: BillingAdapter = {
        ...billing,
        retrieveCheckoutSession: async (sessionId) =>
          sessionId === 'cs_test_123' ? checkoutOf() : null,
      };
      const applied = await applyWebhook(db, webhookBilling, payload, signature, email);
      expect(applied).toEqual({ eventId: 'evt_checkout_1', applied: true });

      const row = await getSubscription(db, orgId);
      expect(row?.plan).toBe('flock');
      expect(row?.seatCount).toBe(3);
      const card = await getCard(db, orgId);
      expect(card?.brand).toBe('Visa');
      expect(card?.last4).toBe('4242');
    });

    it('is idempotent: a replay lands in the same state without a duplicate invoice', async () => {
      const { payload, signature } = signedEvent('evt_checkout_1', 'checkout.session.completed', {
        id: 'cs_test_123',
        metadata: { organizationId: orgId },
      });
      const webhookBilling: BillingAdapter = {
        ...billing,
        retrieveCheckoutSession: async () => checkoutOf(),
      };
      await applyWebhook(db, webhookBilling, payload, signature, email);
      expect((await listInvoices(db, orgId)).map((invoice) => invoice.stripeInvoiceId)).toContain(
        'in_test_first',
      );
      await applyWebhook(db, webhookBilling, payload, signature, email);
      const invoices = await listInvoices(db, orgId);
      expect(
        invoices.filter((invoice) => invoice.stripeInvoiceId === 'in_test_first'),
      ).toHaveLength(1);
      // The receipt rides the invoice.paid event, not the checkout — a
      // checkout with no charge (a trial start) emails nobody.
      expect(email.outbox).toHaveLength(0);
    });
  });

  describe('invoice.paid (W-73, W-77)', () => {
    it('records the invoice to the cent and emails the owner a receipt', async () => {
      await completeCardCheckout(db, billing, orgId, {
        stripePaymentMethodId: 'pm_double_visa',
        brand: 'Visa',
        last4: '4242',
      });
      const { payload, signature } = paidInvoiceEvent('in_test_87', 'evt_paid_1', 8700);
      const applied = await applyWebhook(db, billing, payload, signature, email);
      expect(applied).toEqual({ eventId: 'evt_paid_1', applied: true });

      const invoices = await listInvoices(db, orgId);
      const recorded = invoices.find((invoice) => invoice.stripeInvoiceId === 'in_test_87');
      expect(recorded?.amountCents).toBe(8700); // to the cent, unchanged (W-77)
      expect(recorded?.status).toBe('paid');

      // Q-10: the receipt comes from Pigeon's own address, to the owner.
      expect(email.outbox).toHaveLength(1);
      const receipt = email.outbox[0]!;
      expect(receipt.from).toBe('Pigeon <hello@trypigeon.app>');
      expect(receipt.to).toBe(OWNER_EMAIL);
      expect(receipt.subject).toContain('Your Pigeon receipt');
      expect(receipt.html).toContain('$87.00');
    });

    it('sends the receipt once — a Stripe replay never double-bills the inbox', async () => {
      const { payload, signature } = paidInvoiceEvent('in_test_29', 'evt_paid_2', 2900);
      await applyWebhook(db, billing, payload, signature, email);
      await applyWebhook(db, billing, payload, signature, email);
      expect(email.outbox).toHaveLength(1);
    });
  });

  it('refuses an unverifiable delivery — nothing is applied', async () => {
    const { payload } = signedEvent('evt_bad', 'invoice.paid', {
      id: 'in_test_bad',
      amount_paid: 2900,
      metadata: { organizationId: orgId },
    });
    await expect(applyWebhook(db, billing, payload, 't=1,v1=deadbeef', email)).rejects.toThrow();
    expect(await listInvoices(db, orgId)).toEqual([]);
    expect(email.outbox).toHaveLength(0);
  });

  it('confirms receipt without applying an event that names no workspace', async () => {
    const { payload, signature } = signedEvent('evt_foreign', 'invoice.paid', {
      id: 'in_foreign',
      amount_paid: 500,
      metadata: {},
    });
    const applied = await applyWebhook(db, billing, payload, signature, email);
    expect(applied).toEqual({ eventId: 'evt_foreign', applied: false });
    expect(email.outbox).toHaveLength(0);
  });

  describe('applyBillingEvent directly (the mapper the webhook and tests share)', () => {
    it('downgrades on customer.subscription.deleted (W-71, W-75)', async () => {
      await startTrial(db, orgId, new Date('2026-12-01T12:00:00Z'));
      const applied = await applyBillingEvent(db, {
        id: 'evt_deleted',
        type: 'customer.subscription.deleted',
        organizationId: orgId,
      });
      expect(applied.applied).toBe(true);
      expect((await getSubscription(db, orgId))?.plan).toBe('fledgling');
    });
  });
});
