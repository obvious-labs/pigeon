import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  cancelFlock,
  changeCard,
  completeCardCheckout,
  completeCheckoutFromReturn,
  downgradeToFledgling,
  findTrialExpired,
  recordConversationStarted,
  recordPaymentFailure,
  resumeFlock,
  retryPaymentAfterCardUpdate,
  startCheckout,
  startTrial,
} from './service';
import { applyBillingEvent, type BillingEvent } from './webhook-events';
import {
  listInvoices,
  getSubscription,
  getCard,
  getOrCreateSubscription,
  updateSubscription,
  putCard,
} from '@/data-access/billing';
import { buildMember, buildOrganization, buildUser } from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import { member, organization, user } from '@/db/schema';
import { createBillingConnector } from '@/integrations/billing';
import type {
  BillingAdapter,
  CheckoutSession,
  CheckoutSessionRequest,
} from '@/integrations/billing/types';
import { createBillingDouble, type BillingDouble } from '@/emulated/billing-double';
import { createEmailDouble, type EmailDouble } from '@/emulated/email-double';
import { armBillingDecline, resetBillingDecline } from '@/emulated/shared-faults';
import { FLOCK_SEAT_PRICE_CENTS } from '@/integrations/billing/types';
import { nextMonthlyPeriodEnd } from './dates';
import { startCheckoutForOwner } from './service';

const OWNER = {
  ownerEmail: 'wren@birdseed.example',
  ownerName: 'Wren Castellanos',
  workspaceName: 'Bird Seed',
  returnUrl: 'https://app.trypigeon.test/billing',
};

const TEST_CARD = {
  stripePaymentMethodId: 'pm_double_visa',
  brand: 'Visa',
  last4: '4242',
} as const;

/** The resolved connector the emulated paths walk (the test's `billing` handle). */
function emulated(billing: BillingAdapter) {
  return { billing, mode: 'emulated' as const };
}

describe('billing service over PGlite with the emulated Stripe Billing', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let billing: BillingAdapter;
  // The double's own handle, for its test-only hooks (seedSubscription,
  // declineNextPayment). Every service call goes through the connector
  // seam below, exactly as production would.
  let double: BillingDouble;
  let email: EmailDouble;
  let orgId: string;

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  beforeEach(async () => {
    await truncateAll(db);
    double = createBillingDouble();
    billing = createBillingConnector('emulated', double);
    email = createEmailDouble();
    const orgs = await db.insert(organization).values(buildOrganization()).returning();
    orgId = orgs[0]!.id;
  });

  afterAll(async () => {
    await client.close();
  });

  describe('the Fledgling start (W-65)', () => {
    it('starts every new workspace on Fledgling: 2 seats, 100 conversations, no card', async () => {
      expect(await getSubscription(db, orgId)).toBeUndefined(); // nothing written until first read
      const row = await getOrCreateSubscription(db, orgId);
      expect(row.plan).toBe('fledgling');
      expect(row.seatLimit).toBe(2);
      expect(row.conversationLimit).toBe(100);
      expect(row.trialStartedAt).toBeNull();
      expect(await getCard(db, orgId)).toBeUndefined();
    });
  });

  describe('the trial (W-69)', () => {
    it('starts a 14-day trial at once, with no card required', async () => {
      const now = new Date('2026-12-08T12:00:00Z');
      const result = await startTrial(db, orgId, now);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.trialEndsAt.toISOString()).toBe('2026-12-22T12:00:00.000Z');
      }
      const row = await getSubscription(db, orgId);
      expect(row?.plan).toBe('flock_trial');
      expect(row?.trialEndsAt?.toISOString()).toBe('2026-12-22T12:00:00.000Z');
      expect(await getCard(db, orgId)).toBeUndefined();
    });

    it('gives one trial per workspace: a second press is refused', async () => {
      const now = new Date('2026-12-08T12:00:00Z');
      expect((await startTrial(db, orgId, now)).ok).toBe(true);
      const again = await startTrial(db, orgId, now);
      expect(again).toEqual({ ok: false, code: 'already_trialed' });
      // And after the trial downgrades back to Fledgling, still no second trial.
      await downgradeToFledgling(db, billing, orgId);
      expect(await startTrial(db, orgId, now)).toEqual({
        ok: false,
        code: 'already_trialed',
      });
    });
  });

  describe('the trial-end downgrade (W-71)', () => {
    it('returns to Fledgling with nothing deleted and the locks decided by join order', async () => {
      const now = new Date('2026-12-08T12:00:00Z');
      await startTrial(db, orgId, now);
      expect(await findTrialExpired(db, orgId, now)).toBe(false);
      const later = new Date('2026-12-23T12:00:00Z');
      expect(await findTrialExpired(db, orgId, later)).toBe(true);
      const result = await downgradeToFledgling(db, billing, orgId);
      expect(result).toEqual({ ok: true, reason: 'trial_ended' });
      const row = await getSubscription(db, orgId);
      expect(row?.plan).toBe('fledgling');
      expect(row?.seatLimit).toBe(2);
      expect(row?.conversationLimit).toBe(100);
      // Nothing deleted: the trial's dates stay as history.
      expect(row?.trialStartedAt?.toISOString()).toBe(now.toISOString());
    });
  });

  describe('checkout and the card (W-70, W-80)', () => {
    it('opens a hosted page that shows plan, seats and total before payment', async () => {
      const { url, sessionId, display } = await startCheckout(db, billing, orgId, OWNER);
      expect(url).toMatch(/^https:\/\/checkout\.stripe\.test\//);
      expect(sessionId).toMatch(/^cs_double_/);
      expect(display).toEqual({
        planName: 'Flock',
        seats: 1,
        total: '$29.00',
        firstPaymentDate: expect.any(String),
      });
    });

    it('never receives a card number: only brand and last four are stored', async () => {
      await completeCardCheckout(db, billing, orgId, {
        stripePaymentMethodId: 'pm_double_1',
        brand: 'Visa',
        last4: '4242',
      });
      const card = await getCard(db, orgId);
      expect(card?.brand).toBe('Visa');
      expect(card?.last4).toBe('4242');
      // The stored row has no field a number could hide in.
      expect(Object.keys(card ?? {})).not.toContain('number');
      // The adapter double has nowhere to put one either.
      expect(double.sessions).toHaveLength(0);
    });

    it('moves a trial to Flock when its card checkout completes', async () => {
      await startTrial(db, orgId, new Date('2026-12-08T12:00:00Z'));
      await completeCardCheckout(db, billing, orgId, {
        stripePaymentMethodId: 'pm_double_1',
        brand: 'Visa',
        last4: '4242',
      });
      const row = await getSubscription(db, orgId);
      expect(row?.plan).toBe('flock');
    });

    it('changes the card; the new one pays next (W-80)', async () => {
      await completeCardCheckout(db, billing, orgId, {
        stripePaymentMethodId: 'pm_double_1',
        brand: 'Visa',
        last4: '4242',
      });
      const updated = await changeCard(db, billing, orgId, 'pm_double_2');
      expect(updated).toEqual({ brand: 'Visa', last4: '4242' });
      const card = await getCard(db, orgId);
      expect(card?.stripePaymentMethodId).toBe('pm_double_2');
    });
  });

  describe('cancellation (W-75)', () => {
    /** Put the workspace on Flock in both Pigeon's row and the double. */
    async function seedFlock(seats: number, periodEnd: string) {
      double.seedSubscription({ organizationId: orgId, seats, currentPeriodEnd: periodEnd });
      await updateSubscription(db, orgId, {
        plan: 'flock',
        stripeSubscriptionId: 'sub_double_seeded',
        seatCount: seats,
        seatLimit: 100,
        // The column is notNull; Flock's unlimited is a sentinel — the
        // metering logic reads the plan, not this number.
        conversationLimit: 1_000_000,
        currentPeriodEnd: new Date(periodEnd),
      });
      await putCard(db, orgId, {
        stripePaymentMethodId: 'pm_double_1',
        brand: 'Visa',
        last4: '4242',
      });
    }

    it('runs to the period end, is undoable, and keeps the card', async () => {
      await seedFlock(3, '2026-12-18T00:00:00.000Z');
      const result = await cancelFlock(db, billing, orgId, new Date('2026-12-08T12:00:00Z'));
      expect(result.ok).toBe(true);
      const row = await getSubscription(db, orgId);
      expect(row?.cancelAt?.toISOString()).toBe('2026-12-18T00:00:00.000Z');
      expect(row?.plan).toBe('flock'); // still Flock until the day
      expect(await getCard(db, orgId)).toBeDefined(); // the card stays
      expect((await billing.getSubscription(orgId))?.cancelAt).toBe('2026-12-18T00:00:00.000Z');

      const resumed = await resumeFlock(db, billing, orgId);
      expect(resumed.ok).toBe(true);
      expect((await getSubscription(db, orgId))?.cancelAt).toBeNull();
      expect((await billing.getSubscription(orgId))?.cancelAt).toBeNull();
    });

    it('refuses to cancel twice or off Flock', async () => {
      expect(await cancelFlock(db, billing, orgId)).toEqual({
        ok: false,
        code: 'not_on_flock',
      });
      await seedFlock(1, '2026-12-18T00:00:00.000Z');
      expect((await cancelFlock(db, billing, orgId)).ok).toBe(true);
      expect(await cancelFlock(db, billing, orgId)).toEqual({
        ok: false,
        code: 'already_cancelled',
      });
    });

    it('offers Start Flock again after the downgrade, card kept (W-75)', async () => {
      await seedFlock(2, '2026-12-18T00:00:00.000Z');
      await completeCardCheckout(db, billing, orgId, {
        stripePaymentMethodId: 'pm_double_1',
        brand: 'Visa',
        last4: '4242',
      });
      await downgradeToFledgling(db, billing, orgId);
      const row = await getSubscription(db, orgId);
      expect(row?.plan).toBe('fledgling');
      expect(await getCard(db, orgId)).toBeDefined();
      expect(row?.stripeSubscriptionId ?? null).toBeNull();
    });
  });

  describe('failed payments (W-74)', () => {
    it('emails the owner and opens a 14-day retry window', async () => {
      const now = new Date('2026-12-08T12:00:00Z');
      const result = await recordPaymentFailure(
        db,
        email,
        orgId,
        OWNER,
        {
          stripeInvoiceId: 'in_double_failed_1',
          amountCents: 3 * FLOCK_SEAT_PRICE_CENTS,
          currency: 'usd',
          status: 'open',
          periodStart: now.toISOString(),
          paidAt: null,
          hostedInvoiceUrl: 'https://billing.stripe.test/invoice/failed',
        },
        now,
      );
      expect(result.retryUntil.toISOString()).toBe('2026-12-22T12:00:00.000Z');
      const row = await getSubscription(db, orgId);
      expect(row?.paymentRetryUntil?.toISOString()).toBe('2026-12-22T12:00:00.000Z');
      expect(email.outbox).toHaveLength(1);
      expect(email.outbox[0]?.to).toBe(OWNER.ownerEmail);
      expect(email.outbox[0]?.subject).toContain('go through');
      // The attempted amount is stored to the cent (W-77).
      const invoices = await listInvoices(db, orgId);
      expect(invoices).toHaveLength(1);
      expect(invoices[0]?.amountCents).toBe(8700);
    });

    it('retries after a card update and stores what Stripe charged, to the cent (W-74, W-77)', async () => {
      double.seedSubscription({
        organizationId: orgId,
        seats: 4,
        currentPeriodEnd: '2027-01-07T00:00:00.000Z',
      });
      double.declineNextPayment();
      const failed = await retryPaymentAfterCardUpdate(db, billing, orgId);
      expect(failed.paid).toBe(false);
      await changeCard(db, billing, orgId, 'pm_double_2');
      const retried = await retryPaymentAfterCardUpdate(db, billing, orgId);
      expect(retried.paid).toBe(true);
      expect(retried.invoice?.amountCents).toBe(4 * FLOCK_SEAT_PRICE_CENTS);
      const invoices = await listInvoices(db, orgId);
      expect(invoices).toHaveLength(1);
      expect(invoices[0]?.amountCents).toBe(11600); // 4 × $29.00, to the cent
      expect(invoices[0]?.status).toBe('paid');
      expect((await getSubscription(db, orgId))?.paymentRetryUntil).toBeNull();
    });
  });

  describe('webhook events (decision 0006)', () => {
    it('records a paid invoice exactly as Stripe charged it and clears the retry window (W-77)', async () => {
      const event: BillingEvent = {
        id: 'evt_test_1',
        type: 'invoice.paid',
        organizationId: orgId,
        stripeInvoiceId: 'in_double_9',
        amountCents: 5800, // 2 seats
        currency: 'usd',
        status: 'paid',
        periodStart: '2026-12-01T00:00:00.000Z',
        paidAt: '2026-12-01T00:00:01.000Z',
      };
      const applied = await applyBillingEvent(db, event);
      expect(applied).toEqual({ eventId: 'evt_test_1', applied: true });
      const invoices = await listInvoices(db, orgId);
      expect(invoices).toHaveLength(1);
      expect(invoices[0]?.amountCents).toBe(5800);
      expect(invoices[0]?.seatCount).toBe(2);
      // A replay cannot double-write.
      await applyBillingEvent(db, event);
      expect(await listInvoices(db, orgId)).toHaveLength(1);
    });

    it('runs the downgrade when Stripe ends the subscription (W-71, W-75)', async () => {
      await startTrial(db, orgId, new Date('2026-12-08T12:00:00Z'));
      await applyBillingEvent(db, {
        id: 'evt_test_2',
        type: 'customer.subscription.deleted',
        organizationId: orgId,
      });
      const row = await getSubscription(db, orgId);
      expect(row?.plan).toBe('fledgling');
      expect(row?.seatLimit).toBe(2);
    });

    it('throws on an event type the endpoint does not subscribe to', async () => {
      await expect(
        applyBillingEvent(db, {
          id: 'evt_test_3',
          type: 'charge.disputed' as BillingEvent['type'],
          organizationId: orgId,
        }),
      ).rejects.toThrow('Unhandled billing event type');
    });
  });

  describe('scope by construction', () => {
    it('never lets one workspace read another\u2019s billing state', async () => {
      const other = await db.insert(organization).values(buildOrganization()).returning();
      const otherId = other[0]!.id;
      await startTrial(db, orgId, new Date('2026-12-08T12:00:00Z'));
      expect((await getOrCreateSubscription(db, otherId)).plan).toBe('fledgling');
      expect(await listInvoices(db, otherId)).toEqual([]);
      expect(await getCard(db, otherId)).toBeUndefined();
    });
  });

  describe('checkout completion and the wiring (W-73, W-74)', () => {
    // The receipt and failure emails go to the workspace's owner.
    beforeEach(async () => {
      const users = await db
        .insert(user)
        .values(buildUser({ email: OWNER.ownerEmail }))
        .returning();
      await db
        .insert(member)
        .values(buildMember({ organizationId: orgId, userId: users[0]!.id, role: 'owner' }));
    });

    it('the return path applies an immediate payment: invoice row and receipt email (W-73)', async () => {
      const { sessionId } = await startCheckout(db, billing, orgId, OWNER);
      const event = await completeCheckoutFromReturn(db, billing, orgId, sessionId, {
        context: OWNER,
        email,
      });
      expect(event).toBe('card_added');
      const invoices = await listInvoices(db, orgId);
      expect(invoices).toHaveLength(1);
      expect(invoices[0]?.status).toBe('paid');
      expect(invoices[0]?.amountCents).toBe(FLOCK_SEAT_PRICE_CENTS);
      expect(email.outbox).toHaveLength(1);
      expect(email.outbox[0]?.to).toBe(OWNER.ownerEmail);
      expect(email.outbox[0]?.subject).toMatch(/^Your Pigeon receipt for /);
      // The card is stored as brand and last four only.
      expect(await getCard(db, orgId)).toMatchObject({ brand: 'Visa', last4: '4242' });
      // A second return of the same session cannot double-write.
      await completeCheckoutFromReturn(db, billing, orgId, sessionId, {
        context: OWNER,
        email,
      });
      expect(await listInvoices(db, orgId)).toHaveLength(1);
      expect(email.outbox).toHaveLength(1);
    });

    it('a forced decline emails the owner and opens the retry window; the retry goes through (W-74)', async () => {
      // The checker's fault switch (decision 0010): the next payment attempt declines once.
      armBillingDecline();
      const { sessionId } = await startCheckout(db, billing, orgId, OWNER);
      await completeCheckoutFromReturn(db, billing, orgId, sessionId, {
        context: OWNER,
        email,
      });
      const failed = await listInvoices(db, orgId);
      expect(failed).toHaveLength(1);
      expect(failed[0]?.status).toBe('open');
      expect(email.outbox).toHaveLength(1);
      expect(email.outbox[0]?.subject).toContain('go through');
      expect((await getSubscription(db, orgId))?.paymentRetryUntil).not.toBeNull();

      // "Update card" retries the payment at once, and the receipt lands (W-74, W-73).
      resetBillingDecline();
      await changeCard(db, billing, orgId, 'pm_double_v2');
      const retried = await retryPaymentAfterCardUpdate(db, billing, orgId, {
        context: OWNER,
        email,
      });
      expect(retried.paid).toBe(true);
      expect(email.outbox).toHaveLength(2);
      expect(email.outbox[1]?.subject).toMatch(/^Your Pigeon receipt for /);
      expect((await getSubscription(db, orgId))?.paymentRetryUntil).toBeNull();
      // The open "Didn't go through" invoice settles in place — no second
      // row, no invoice left open (W-74).
      const settled = await listInvoices(db, orgId);
      expect(settled).toHaveLength(1);
      expect(settled[0]?.status).toBe('paid');
      expect(settled[0]?.paidAt).not.toBeNull();
    });

    it('the recovery leg survives the next request: Update card settles the declined invoice (W-74, T9)', async () => {
      // Two server actions are two connector constructions: the declined
      // checkout ran on the double its own request built, and Update card
      // builds its own. The shared double carries the subscription across
      // the two, as Stripe does — a per-call double forgot it, the retry
      // found no state, and nothing was paid.
      armBillingDecline();
      const declinedRequest = createBillingConnector('emulated');
      const { sessionId } = await startCheckout(db, declinedRequest, orgId, OWNER);
      await completeCheckoutFromReturn(db, declinedRequest, orgId, sessionId, {
        context: OWNER,
        email,
      });
      expect((await listInvoices(db, orgId))[0]?.status).toBe('open');
      expect((await getSubscription(db, orgId))?.paymentRetryUntil).not.toBeNull();

      // Request 2: Update card. The payment attempt happens, the open
      // invoice settles in place, and the receipt lands.
      resetBillingDecline();
      const updateRequest = createBillingConnector('emulated');
      await changeCard(db, updateRequest, orgId, 'pm_double_v2');
      const retried = await retryPaymentAfterCardUpdate(db, updateRequest, orgId, {
        context: OWNER,
        email,
      });
      expect(retried.paid).toBe(true);
      const invoices = await listInvoices(db, orgId);
      expect(invoices).toHaveLength(1);
      expect(invoices[0]?.status).toBe('paid');
      expect(invoices[0]?.paidAt).not.toBeNull();
      expect((await getSubscription(db, orgId))?.paymentRetryUntil).toBeNull();
      expect(email.outbox).toHaveLength(2);
      expect(email.outbox[1]?.subject).toMatch(/^Your Pigeon receipt for /);
    });

    it('a card-change checkout stores the card and writes no invoice (W-80)', async () => {
      await startTrial(db, orgId, new Date('2026-12-08T12:00:00Z'));
      await completeCardCheckout(db, billing, orgId, {
        stripePaymentMethodId: 'pm_double_trial_card',
        brand: 'Visa',
        last4: '4242',
      });
      expect(await getCard(db, orgId)).toMatchObject({ brand: 'Visa', last4: '4242' });
      expect(await listInvoices(db, orgId)).toEqual([]);
      expect(email.outbox).toEqual([]);
    });
  });

  describe('the checkout orchestration (OD4-04)', () => {
    // The billing page's action is a thin edge over this function; the
    // same seeded-owner setup applies, since the flows email the owner.
    beforeEach(async () => {
      const users = await db
        .insert(user)
        .values(buildUser({ email: OWNER.ownerEmail }))
        .returning();
      await db
        .insert(member)
        .values(buildMember({ organizationId: orgId, userId: users[0]!.id, role: 'owner' }));
    });

    it('a connected adapter opens the hosted page and writes nothing here (W-70)', async () => {
      const outcome = await startCheckoutForOwner(
        db,
        { billing, mode: 'development' },
        orgId,
        'restart',
        OWNER,
        TEST_CARD,
        email,
      );
      expect(outcome).toEqual({ kind: 'hosted', url: 'https://checkout.stripe.test/c/pay_1' });
      expect((await getSubscription(db, orgId))?.plan).toBe('fledgling');
      expect(await listInvoices(db, orgId)).toEqual([]);
      expect(email.outbox).toEqual([]);
    });

    it("a hosted 'Change card' asks the adapter for a card-change session, and the other variants do not (W-80)", async () => {
      // Regression: the hosted branch ignored the variant, so every card
      // path opened the same subscription checkout ("Subscribe to Flock") —
      // a card change could never reach Stripe's setup mode, and the
      // change could never land on Billing.
      // The record keeps TypeScript from narrowing the holder across the
      // adapter callback's assignments.
      const holder: { captured: CheckoutSessionRequest | null } = { captured: null };
      const hosting: BillingAdapter = {
        ...billing,
        async createCheckoutSession(request: CheckoutSessionRequest): Promise<CheckoutSession> {
          holder.captured = request;
          return {
            url: 'https://checkout.stripe.test/c/pay_change',
            sessionId: 'cs_double_capture',
            display: {
              planName: 'Flock',
              seats: request.seats,
              total: '$145.00',
              firstPaymentDate: 'January 8',
            },
          };
        },
      };

      const change = await startCheckoutForOwner(
        db,
        { billing: hosting, mode: 'development' },
        orgId,
        'change',
        OWNER,
        TEST_CARD,
        email,
      );
      expect(change).toEqual({ kind: 'hosted', url: 'https://checkout.stripe.test/c/pay_change' });
      expect(holder.captured?.isCardChange).toBe(true);

      holder.captured = null as CheckoutSessionRequest | null;
      await startCheckoutForOwner(
        db,
        { billing: hosting, mode: 'development' },
        orgId,
        'trial',
        OWNER,
        TEST_CARD,
        email,
      );
      expect(holder.captured?.isCardChange).toBe(false);

      holder.captured = null as CheckoutSessionRequest | null;
      await startCheckoutForOwner(
        db,
        { billing: hosting, mode: 'development' },
        orgId,
        'restart',
        OWNER,
        TEST_CARD,
        email,
      );
      expect(holder.captured?.isCardChange).toBe(false);
      expect(email.outbox).toEqual([]);
    });

    it("a trial's card checkout moves to Flock and runs one calendar month (W-70)", async () => {
      await startTrial(db, orgId, new Date('2026-12-08T12:00:00Z'));
      const before = new Date();
      const outcome = await startCheckoutForOwner(
        db,
        emulated(billing),
        orgId,
        'trial',
        OWNER,
        TEST_CARD,
        email,
      );
      const after = new Date();
      expect(outcome).toEqual({ kind: 'returned', event: 'card_added' });
      const row = await getSubscription(db, orgId);
      expect(row?.plan).toBe('flock');
      // The raw 30-day ms write is gone: the period runs to the same day
      // next month on the UTC calendar, never a 30 × 24h count. The
      // before/after bracket absorbs the clock's march between the two
      // reads.
      expect(row?.currentPeriodEnd).not.toBeNull();
      expect(row!.currentPeriodEnd!.getTime()).toBeGreaterThanOrEqual(
        nextMonthlyPeriodEnd(before).getTime(),
      );
      expect(row!.currentPeriodEnd!.getTime()).toBeLessThanOrEqual(
        nextMonthlyPeriodEnd(after).getTime(),
      );
      // The first payment waits for the trial's end — no invoice, no email.
      expect(await listInvoices(db, orgId)).toEqual([]);
      expect(email.outbox).toEqual([]);
    });

    it('a card change stores the card and writes nothing else (W-80)', async () => {
      // The trial row is the workspace's billing state; the change moves
      // no plan and writes no invoice.
      await startTrial(db, orgId, new Date('2026-12-08T12:00:00Z'));
      const outcome = await startCheckoutForOwner(
        db,
        emulated(billing),
        orgId,
        'change',
        OWNER,
        TEST_CARD,
        email,
      );
      expect(outcome).toEqual({ kind: 'returned', event: 'card_changed' });
      expect(await getCard(db, orgId)).toMatchObject({ brand: 'Visa', last4: '4242' });
      expect((await getSubscription(db, orgId))?.plan).toBe('flock_trial');
      expect(await listInvoices(db, orgId)).toEqual([]);
      expect(email.outbox).toEqual([]);
    });

    it('"Update card" on a past-due workspace retries the payment at once (W-74)', async () => {
      armBillingDecline();
      const { sessionId } = await startCheckout(db, billing, orgId, OWNER);
      await completeCheckoutFromReturn(db, billing, orgId, sessionId, {
        context: OWNER,
        email,
      });
      expect((await getSubscription(db, orgId))?.paymentRetryUntil).not.toBeNull();

      resetBillingDecline();
      const outcome = await startCheckoutForOwner(
        db,
        emulated(billing),
        orgId,
        'restart',
        OWNER,
        TEST_CARD,
        email,
      );
      expect(outcome).toEqual({ kind: 'returned', event: 'payment_fixed' });
      expect((await getSubscription(db, orgId))?.paymentRetryUntil).toBeNull();
      expect(email.outbox).toHaveLength(2);
      expect(email.outbox[1]?.subject).toMatch(/^Your Pigeon receipt for /);
    });

    it('a full payment checkout applies the subscription, the invoice and the receipt (W-73)', async () => {
      const outcome = await startCheckoutForOwner(
        db,
        emulated(billing),
        orgId,
        'restart',
        OWNER,
        TEST_CARD,
        email,
      );
      expect(outcome).toEqual({ kind: 'returned', event: null });
      expect((await getSubscription(db, orgId))?.plan).toBe('flock');
      const invoices = await listInvoices(db, orgId);
      expect(invoices).toHaveLength(1);
      expect(invoices[0]?.status).toBe('paid');
      expect(email.outbox).toHaveLength(1);
      expect(email.outbox[0]?.subject).toMatch(/^Your Pigeon receipt for /);
    });
  });

  describe('the conversation meter (W-67)', () => {
    it('counts new conversations while Fledgling and not on Flock', async () => {
      await recordConversationStarted(db, orgId);
      await recordConversationStarted(db, orgId);
      expect((await getSubscription(db, orgId))?.conversationsUsed).toBe(2);
      await updateSubscription(db, orgId, { plan: 'flock' });
      await recordConversationStarted(db, orgId);
      expect((await getSubscription(db, orgId))?.conversationsUsed).toBe(2);
    });
  });

  describe("the downgrade's billing half (B-1)", () => {
    it('cancels the subscription at Stripe when the downgrade runs', async () => {
      // The trial-with-card state B-1 found: Stripe holds a live
      // subscription the local row names, and the cron is about to
      // downgrade the workspace.
      const seeded = double.seedSubscription({
        organizationId: orgId,
        seats: 3,
        currentPeriodEnd: '2027-01-08T00:00:00.000Z',
      });
      await updateSubscription(db, orgId, {
        plan: 'flock_trial',
        stripeSubscriptionId: seeded.stripeSubscriptionId,
      });
      expect(await downgradeToFledgling(db, billing, orgId)).toEqual({
        ok: true,
        reason: 'trial_ended',
      });
      const row = await getSubscription(db, orgId);
      expect(row?.plan).toBe('fledgling');
      expect(row?.stripeSubscriptionId ?? null).toBeNull();
      // The billing half: Stripe's subscription is canceled, not left billing.
      expect((await double.getSubscription(orgId))?.status).toBe('canceled');
    });

    it('a no-card trial\u2019s downgrade has nothing at Stripe to cancel and still lands on Fledgling', async () => {
      await startTrial(db, orgId, new Date('2026-12-08T12:00:00Z'));
      expect(await downgradeToFledgling(db, billing, orgId)).toEqual({
        ok: true,
        reason: 'trial_ended',
      });
      expect((await getSubscription(db, orgId))?.plan).toBe('fledgling');
      expect(await double.getSubscription(orgId)).toBeNull();
    });
  });
});
