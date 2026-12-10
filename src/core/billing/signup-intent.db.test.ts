import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { startTrial } from './service';
import { FLOCK_TRIAL_INTENT, parseSignupIntent } from './signup-intent';
import { getOrCreateSubscription, getSubscription } from '@/data-access/billing';
import type { SignupAlertSender } from '@/integrations/signup-alert/types';
import { ensureWorkspaceForUser } from '@/core/setup/service';
import { buildUser } from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import { user } from '@/db/schema';

/**
 * The P-7 wiring over PGlite, in the order the app performs it: the shell
 * creates the workspace (`ensureWorkspaceForUser`, the W-5 landing), reads
 * the CTA's cookie, and calls the billing domain's `startTrial`. The
 * fail-safe sign-up alert double keeps the creation offline, as the setup
 * tests do.
 */
const QUIET_ALERT: SignupAlertSender = {
  async notifyWorkspaceSignup() {},
};

describe('the Flock-trial CTA wiring (P-7) over PGlite', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let userId: string;

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  beforeEach(async () => {
    await truncateAll(db);
    const users = await db.insert(user).values(buildUser()).returning();
    userId = users[0]!.id;
  });

  afterAll(async () => {
    await client.close();
  });

  /** A brand-new sign-up, as the shell lands it, with the CTA's cookie value. */
  async function signUpWith(cookieValue: string | undefined) {
    const created = await ensureWorkspaceForUser(
      db,
      { id: userId, email: 'wren@birdseed.example' },
      { signupAlertEmulated: QUIET_ALERT },
    );
    const intent = parseSignupIntent(cookieValue);
    // The shell's consumption: only the Flock intent reaches startTrial.
    if (intent === 'flock_trial') await startTrial(db, created.id);
    return { created, intent };
  }

  it('a sign-up from the CTA starts the 14-day trial, with no card', async () => {
    const { created } = await signUpWith(FLOCK_TRIAL_INTENT);
    const subscription = await getSubscription(db, created.id);
    expect(subscription?.plan).toBe('flock_trial');
    expect(subscription?.trialStartedAt).not.toBeNull();
    expect(
      (subscription?.trialEndsAt?.getTime() ?? 0) - (subscription?.trialStartedAt?.getTime() ?? 0),
    ).toBe(14 * 24 * 60 * 60 * 1000);
  });

  it('a regular Start free sign-up stays on Fledgling', async () => {
    const { created, intent } = await signUpWith(undefined);
    expect(intent).toBeUndefined();
    // No billing touch has happened, so no subscription row exists yet;
    // the first read (billing screens, limits) creates it as Fledgling.
    await expect(getSubscription(db, created.id)).resolves.toBeUndefined();
    const subscription = await getOrCreateSubscription(db, created.id);
    expect(subscription.plan).toBe('fledgling');
    expect(subscription.trialStartedAt).toBeNull();
    expect(subscription.trialEndsAt).toBeNull();
  });

  it('a stale or hand-edited mark reads as no intent', async () => {
    const { intent } = await signUpWith('start');
    expect(intent).toBeUndefined();
  });
});
