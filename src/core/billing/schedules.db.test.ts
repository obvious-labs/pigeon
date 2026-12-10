import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { expirePaymentRetries, resetMonthlyConversations, sendTrialReminders } from './schedules';
import { completeCardCheckout, recordPaymentFailure, startTrial } from './service';
import { getCard, getSubscription, putCard, updateSubscription } from '@/data-access/billing';
import { member, organization, user } from '@/db/schema';
import { createBillingConnector } from '@/integrations/billing';
import type { BillingAdapter } from '@/integrations/billing/types';
import { buildMember, buildOrganization, buildUser } from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import { createBillingDouble, type BillingDouble } from '@/emulated/billing-double';
import { createEmailDouble, type EmailDouble } from '@/emulated/email-double';

const APP_URL = 'https://app.trypigeon.test';

const OWNER = {
  ownerEmail: 'wren@birdseed.example',
  ownerName: 'Wren Castellanos',
  workspaceName: 'Bird Seed',
  returnUrl: `${APP_URL}/billing`,
};

/** Fixed dates around a trial started December 1: it ends December 15. */
const DEC_1 = new Date('2026-12-01T12:00:00Z');
const DEC_8 = new Date('2026-12-08T12:00:00Z');
const DEC_12 = new Date('2026-12-12T12:00:00Z'); // 3 days before the trial ends
const DEC_13 = new Date('2026-12-13T12:00:00Z');

describe('billing schedules over PGlite with the emulated providers', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let billing: BillingAdapter;
  // The double's own handle, for its test-only hooks (seedSubscription).
  // Every domain call goes through the connector seam, exactly as the cron
  // routes would in production.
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
    const users = await db
      .insert(user)
      .values(buildUser({ email: OWNER.ownerEmail }))
      .returning();
    await db
      .insert(member)
      .values(buildMember({ organizationId: orgId, userId: users[0]!.id, role: 'owner' }));
  });

  afterAll(async () => {
    await client.close();
  });

  describe('the monthly conversation-count reset (W-67)', () => {
    it('returns every metered count to zero and records when it reset', async () => {
      await updateSubscription(db, orgId, { conversationsUsed: 37 });
      const result = await resetMonthlyConversations(db, DEC_1);
      expect(result.workspacesReset).toBe(1);
      const row = await getSubscription(db, orgId);
      expect(row?.conversationsUsed).toBe(0);
      expect(row?.conversationsResetAt?.toISOString()).toBe('2026-12-01T12:00:00.000Z');
    });

    it('resets a count past the limit too — Ami may sort again (W-67)', async () => {
      await updateSubscription(db, orgId, { conversationsUsed: 115 });
      const result = await resetMonthlyConversations(db, DEC_1);
      expect(result.workspacesReset).toBe(1);
      expect((await getSubscription(db, orgId))?.conversationsUsed).toBe(0);
    });

    it('is idempotent: a second run finds nothing to do', async () => {
      await updateSubscription(db, orgId, { conversationsUsed: 37 });
      await resetMonthlyConversations(db, DEC_1);
      const again = await resetMonthlyConversations(db, DEC_8);
      expect(again.workspacesReset).toBe(0);
    });
  });

  describe('the trial-ending reminder (W-71)', () => {
    beforeEach(async () => {
      // The trial starts through the real domain entry, over the emulated
      // adapter: a 14-day trial from December 1 ends December 15.
      await startTrial(db, orgId, DEC_1);
    });

    it('says nothing a week out', async () => {
      const result = await sendTrialReminders(db, { appUrl: APP_URL }, email, DEC_8);
      expect(result.reminded).toEqual([]);
      expect(email.outbox).toHaveLength(0);
    });

    it('emails the owner three days out, once, and records it', async () => {
      const result = await sendTrialReminders(db, { appUrl: APP_URL }, email, DEC_12);
      expect(result.reminded).toEqual([orgId]);
      expect(email.outbox).toHaveLength(1);
      expect(email.outbox[0]?.to).toBe(OWNER.ownerEmail);
      expect(email.outbox[0]?.subject).toBe('Your Flock trial ends on December 15');
      expect(email.outbox[0]?.html).toContain(`${APP_URL}/billing`);
      const row = await getSubscription(db, orgId);
      expect(row?.trialReminderSentAt?.toISOString()).toBe('2026-12-12T12:00:00.000Z');
    });

    it('never emails twice for one trial — cron delivery is at-least-once', async () => {
      await sendTrialReminders(db, { appUrl: APP_URL }, email, DEC_12);
      const again = await sendTrialReminders(db, { appUrl: APP_URL }, email, DEC_13);
      expect(again.reminded).toEqual([]);
      expect(email.outbox).toHaveLength(1);
    });

    it('stays quiet once a card is on file and the workspace is on Flock', async () => {
      await completeCardCheckout(db, billing, orgId, {
        stripePaymentMethodId: 'pm_double_visa',
        brand: 'Visa',
        last4: '4242',
      });
      const result = await sendTrialReminders(db, { appUrl: APP_URL }, email, DEC_12);
      expect(result.reminded).toEqual([]);
      expect(email.outbox).toHaveLength(0);
    });
  });

  describe('the payment-retry expiry (W-74)', () => {
    beforeEach(async () => {
      // A Flock workspace whose payment failed on November 24: the domain
      // entry sets the 14-day retry window, ending December 8. The row is
      // put on Flock the way a completed checkout would leave it.
      double.seedSubscription({
        organizationId: orgId,
        seats: 3,
        currentPeriodEnd: '2026-12-24T12:00:00Z',
      });
      await updateSubscription(db, orgId, { plan: 'flock', seatCount: 3 });
      await completeCardCheckout(db, billing, orgId, {
        stripePaymentMethodId: 'pm_double_visa',
        brand: 'Visa',
        last4: '4242',
      });
      await recordPaymentFailure(db, email, orgId, OWNER, null, new Date('2026-11-24T12:00:00Z'));
      // The failure email below is PR #18's flow; this job sends nothing,
      // so the retry tests assert the outbox stays at exactly that one.
    });

    it('leaves Flock alone while the retry window is open', async () => {
      const result = await expirePaymentRetries(db, billing, DEC_1);
      expect(result.downgraded).toEqual([]);
      expect((await getSubscription(db, orgId))?.plan).toBe('flock');
      expect(email.outbox).toHaveLength(1); // only the failure email, nothing new
    });

    it('goes back to Fledgling once the window closes — nothing deleted, card kept', async () => {
      const result = await expirePaymentRetries(db, billing, DEC_8);
      expect(result.downgraded).toEqual([orgId]);
      const row = await getSubscription(db, orgId);
      expect(row?.plan).toBe('fledgling');
      expect(row?.seatLimit).toBe(2);
      expect(row?.conversationLimit).toBe(100);
      expect(row?.paymentRetryUntil).toBeNull();
      const card = await getCard(db, orgId);
      expect(card?.last4).toBe('4242');
      expect(email.outbox).toHaveLength(1); // the downgrade itself sends nothing
    });

    it('the downgrade cancels the subscription at Stripe too (B-1)', async () => {
      // The billing half of the downgrade: Stripe must stop billing a
      // workspace the cron moved to Fledgling, not keep its subscription
      // live because only the local id was nulled.
      await expirePaymentRetries(db, billing, DEC_8);
      expect((await double.getSubscription(orgId))?.status).toBe('canceled');
    });

    it('is idempotent: the second run finds no workspace still on Flock', async () => {
      await expirePaymentRetries(db, billing, DEC_8);
      const again = await expirePaymentRetries(db, billing, new Date('2026-12-09T12:00:00Z'));
      expect(again.downgraded).toEqual([]);
      expect(email.outbox).toHaveLength(1);
    });
  });

  describe('the cancelled-Flock expiry (W-75)', () => {
    // A cancelled Flock whose paid-through day is November 20, left in place
    // by the cancellation — the way W-75's walk found past-dated cancelled
    // workspaces stuck on Flock forever.
    beforeEach(async () => {
      double.seedSubscription({
        organizationId: orgId,
        seats: 3,
        currentPeriodEnd: '2026-11-20T12:00:00Z',
      });
      await updateSubscription(db, orgId, {
        plan: 'flock',
        seatCount: 3,
        cancelAt: new Date('2026-11-20T12:00:00Z'),
      });
      await putCard(db, orgId, {
        stripePaymentMethodId: 'pm_double_visa',
        brand: 'Visa',
        last4: '4242',
      });
    });

    it('leaves a cancelled Flock alone until its paid-through day has passed', async () => {
      const result = await expirePaymentRetries(db, billing, new Date('2026-11-20T06:00:00Z'));
      expect(result.downgraded).toEqual([]);
      expect((await getSubscription(db, orgId))?.plan).toBe('flock');
    });

    it('returns to Fledgling on the paid-through day — nothing deleted, card kept', async () => {
      const result = await expirePaymentRetries(db, billing, new Date('2026-11-21T06:00:00Z'));
      expect(result.downgraded).toEqual([orgId]);
      const row = await getSubscription(db, orgId);
      expect(row?.plan).toBe('fledgling');
      expect(row?.cancelAt).toBeNull();
      expect(row?.seatLimit).toBe(2);
      // The card row is kept for "Start Flock again" (W-75).
      expect((await getCard(db, orgId))?.last4).toBe('4242');
      expect(email.outbox).toHaveLength(0); // the downgrade itself sends nothing
    });
  });

  describe('the expired-trial downgrade (W-71)', () => {
    // A Flock trial started December 1 in the same daily run as the retry
    // expiry — this cron owns the downgrade, the reminder path only emails.
    beforeEach(async () => {
      await startTrial(db, orgId, DEC_1);
      expect(email.outbox).toHaveLength(0);
    });

    it('leaves a live trial alone — 3 days left is not expired', async () => {
      const result = await expirePaymentRetries(db, billing, DEC_12);
      expect(result.downgraded).toEqual([]);
      const row = await getSubscription(db, orgId);
      expect(row?.plan).toBe('flock_trial');
    });

    it('downgrades to Fledgling the day after the trial ends', async () => {
      const result = await expirePaymentRetries(db, billing, new Date('2026-12-16T12:00:00Z'));
      expect(result.downgraded).toEqual([orgId]);
      const row = await getSubscription(db, orgId);
      expect(row?.plan).toBe('fledgling');
      expect(row?.trialEndsAt).toBeNull();
      expect(email.outbox).toHaveLength(0); // the downgrade itself sends nothing
    });

    it('is idempotent: the second run finds nothing still on trial', async () => {
      await expirePaymentRetries(db, billing, new Date('2026-12-16T12:00:00Z'));
      const again = await expirePaymentRetries(db, billing, new Date('2026-12-17T12:00:00Z'));
      expect(again.downgraded).toEqual([]);
    });
  });
});
