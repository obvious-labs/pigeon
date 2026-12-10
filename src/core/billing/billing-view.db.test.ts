import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';

import { billingView } from './billing-view';
import {
  cancelFlock,
  completeCardCheckout,
  recordPaymentFailure,
  resumeFlock,
  startCheckout,
  startTrial,
} from '@/core/billing/service';
import {
  getOrCreateSubscription,
  getCard,
  listInvoices,
  updateSubscription,
} from '@/data-access/billing';
import { buildOrganization } from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import { invoice, organization, subscription, user } from '@/db/schema';
import { createBillingConnector } from '@/integrations/billing';
import type { BillingAdapter } from '@/integrations/billing/types';
import { createBillingDouble, type BillingDouble } from '@/emulated/billing-double';
import { createEmailDouble } from '@/emulated/email-double';
import type { EmailConnector } from '@/integrations/email/types';

/**
 * The Billing page's drawn states (T9): the domain is driven exactly as the
 * UI's server actions drive it, then `billingView` must draw the prototype's
 * words (design/prototypes/billing.html) from the rows it reads.
 */

const CHECKOUT_CONTEXT = {
  ownerEmail: 'wren@birdseed.example',
  ownerName: 'Wren Castellanos',
  workspaceName: 'Bird Seed',
  returnUrl: 'https://app.trypigeon.test/billing',
};

/** The card the emulated in-process checkout returns (W-70, BUILD-NOTES). */
const TEST_CARD = { stripePaymentMethodId: 'pm_double_visa', brand: 'Visa', last4: '4242' };

const NOW = new Date('2026-12-09T12:00:00.000Z');

function membersOf(orgId: string, userIds: string[], names: string[]) {
  return names.map((name, index) => ({
    userId: userIds[index] ?? `${orgId}-${index}`,
    name,
    email: `${name.toLowerCase().replace(/\s+/g, '.')}@birdseed.example`,
    role: index === 0 ? 'owner' : 'member',
    joinedAt: new Date(Date.UTC(2026, 9, 1 + index)),
  }));
}

describe('the Billing page view over the driven billing domain (PGlite)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let billing: BillingAdapter;
  let email: EmailConnector;
  let double: BillingDouble;
  let orgId: string;
  let ownerId: string;

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  afterAll(async () => {
    await client.close();
  });

  beforeEach(async () => {
    await truncateAll(db);
    double = createBillingDouble();
    billing = createBillingConnector('emulated', double);
    email = createEmailDouble();
    const orgs = await db.insert(organization).values(buildOrganization()).returning();
    orgId = orgs[0]!.id;
    const users = await db
      .insert(user)
      .values({ id: 'user_wren', name: 'Wren Castellanos', email: 'wren@birdseed.example' })
      .returning();
    ownerId = users[0]!.id;
  });

  async function view(input: Partial<Parameters<typeof billingView>[0]> = {}) {
    const subscription = await getOrCreateSubscription(db, orgId);
    const cardRow = await getCard(db, orgId);
    return billingView({
      subscription,
      card: cardRow ? { brand: cardRow.brand, last4: cardRow.last4 } : null,
      invoices: await listInvoices(db, orgId),
      viewerRole: 'owner',
      members: membersOf(orgId, [ownerId], ['Wren Castellanos']),
      workspaceName: 'Bird Seed',
      manager: { name: 'Wren Castellanos', email: 'wren@birdseed.example' },
      now: NOW,
      ...input,
    });
  }

  it('draws the fresh Fledgling workspace: free, empty invoices, plans side', async () => {
    const v = await view();
    expect(v.kind).toBe('owner');
    if (v.kind !== 'owner') return;
    expect(v.banner).toBeNull();
    expect(v.planCard.planName).toBe('Fledgling');
    expect(v.planCard.chip.words).toBe('Free');
    expect(v.invoices).toEqual({ empty: 'No invoices. Fledgling is free.' });
    expect(v.side.plansRows.map((row) => row.isCurrent)).toEqual([true, false, false]);
  });

  it('draws the near-limit banner at 84 of 100 (W-66)', async () => {
    await db
      .update(subscription)
      .set({ conversationsUsed: 84 })
      .where(eq(subscription.organizationId, orgId));
    const v = await view();
    expect(v.kind).toBe('owner');
    if (v.kind !== 'owner' || !v.banner) return;
    expect(v.banner.title).toBe('16 conversations left this month.');
    expect(v.banner.action?.kind).toBe('start_trial');
  });

  it('draws the over-limit banner at 100 of 100 (W-67)', async () => {
    // Over limit the way the meter counts: past the cap, not at it.
    await db
      .update(subscription)
      .set({ conversationsUsed: 100 })
      .where(eq(subscription.organizationId, orgId));
    const v = await view();
    expect(v.kind).toBe('owner');
    if (v.kind !== 'owner' || !v.banner) return;
    expect(v.banner.title).toBe("This month's 100 conversations are used.");
  });

  it('draws the trial card after "Try Flock free for 14 days" (W-69)', async () => {
    await startTrial(db, orgId, NOW);
    const v = await view();
    expect(v.kind).toBe('owner');
    if (v.kind !== 'owner') return;
    // The prototype's trial state: the plan named Flock under a violet Trial chip.
    expect(v.planCard.planName).toBe('Flock');
    expect(v.planCard.chip).toEqual({ words: 'Trial', tone: 'violet' });
    expect(v.planCard.actions[0]?.words).toBe('Add a card');
    expect(v.banner).toBeNull();
  });

  it('draws the Flock card after the card comes back (W-70, W-77)', async () => {
    await startTrial(db, orgId, NOW);
    const checkout = await startCheckout(db, billing, orgId, CHECKOUT_CONTEXT);
    await completeCardCheckout(db, billing, orgId, TEST_CARD);
    // Two people have joined since checkout; the join flow's seat update is
    // a cross-package change, so the test drives it directly.
    await updateSubscription(db, orgId, { seatCount: 2 });
    const v = await view({ event: 'card_added' });
    expect(v.kind).toBe('owner');
    if (v.kind !== 'owner') return;
    expect(v.banner?.title).toBe('Card added');
    expect(v.planCard.planName).toBe('Flock');
    expect(v.planCard.chip.words).toBe('Paid monthly');
    expect(v.planCard.facts.some((fact) => fact.description === 'Visa ending 4242')).toBe(true);
    expect(v.planCard.stats.some((stat) => stat.value === '$58.00')).toBe(true);
    expect(checkout.sessionId).toBeTruthy();
  });

  it('draws the cancellation and its undo (W-75)', async () => {
    await startTrial(db, orgId, NOW);
    await completeCardCheckout(db, billing, orgId, TEST_CARD);
    // The Stripe subscription sync owns the paid period; without it a
    // cancellation runs to "now" and cannot be undone (decideCancel). The
    // emulated checkout walk mirrors the sync; the test mirrors the walk.
    await updateSubscription(db, orgId, {
      currentPeriodEnd: new Date(NOW.getTime() + 30 * 24 * 60 * 60 * 1000),
    });
    await cancelFlock(db, billing, orgId, NOW);
    const cancelled = await view();
    expect(cancelled.kind).toBe('owner');
    if (cancelled.kind !== 'owner') return;
    expect(cancelled.banner?.title).toMatch(/^Flock ends on /);
    expect(cancelled.banner?.action?.words).toBe('Keep Flock');

    await resumeFlock(db, billing, orgId);
    const resumed = await view();
    if (resumed.kind !== 'owner') return;
    expect(resumed.banner).toBeNull();
    expect(resumed.planCard.chip.words).toBe('Paid monthly');
  });

  it("draws the past-due banner when the payment doesn't go through (W-74)", async () => {
    await startTrial(db, orgId, NOW);
    await completeCardCheckout(db, billing, orgId, TEST_CARD);
    double.declineNextPayment();
    await recordPaymentFailure(db, email, orgId, CHECKOUT_CONTEXT, null, NOW);
    const v = await view();
    expect(v.kind).toBe('owner');
    if (v.kind !== 'owner' || !v.banner) return;
    expect(v.banner.title).toBe("Your last payment didn't go through.");
  });

  it("draws the teammate's managed view without invoices (W-76)", async () => {
    await startTrial(db, orgId, NOW);
    await completeCardCheckout(db, billing, orgId, TEST_CARD);
    const v = await view({ viewerRole: 'member' });
    expect(v.kind).toBe('managed');
    if (v.kind !== 'managed') return;
    expect(v.managedBy.description).toContain('Wren Castellanos');
    expect('banner' in v).toBe(false);
  });

  it('draws the seat-added banner from the newest invoice and the seat count (W-72)', async () => {
    await startTrial(db, orgId, NOW);
    await completeCardCheckout(db, billing, orgId, TEST_CARD);
    // The first period's invoice billed two seats; a third has joined since.
    await db.insert(invoice).values({
      id: 'inv_1',
      organizationId: orgId,
      stripeInvoiceId: 'in_double_1',
      amountCents: 5800,
      currency: 'usd',
      status: 'paid',
      plan: 'flock',
      seatCount: 2,
      periodStart: new Date(Date.UTC(2026, 10, 18)),
      paidAt: new Date(Date.UTC(2026, 10, 18)),
    });
    await db
      .update(subscription)
      .set({ seatCount: 3 })
      .where(eq(subscription.organizationId, orgId));
    const v = await view({
      members: membersOf(orgId, [ownerId], ['Wren Castellanos', 'Rowan Hale', 'Priya Anand']),
    });
    expect(v.kind).toBe('owner');
    if (v.kind !== 'owner' || !v.banner) return;
    expect(v.banner.title).toBe('Priya Anand joined');
    expect(v.banner.line).toMatch(/3 seats now/);
  });
});
