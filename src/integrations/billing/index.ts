/**
 * The billing adapter (decision 0006): Pigeon's own Stripe Billing, test
 * mode only in v1. Emulated mode is the stateful double from src/test-support
 * — the mode every test and CI run uses. Development (preview) and production
 * modes build the real test-mode adapter (src/integrations/billing/stripe.ts);
 * without a configured key, development falls back to the double loudly (the
 * core connector catches it) and production fails the call, never a silent 500.
 */
import { AdapterNotImplementedError } from '../errors';
import { type AdapterMode } from '../modes';
import { getEnv } from '@/env';
import { sharedBillingDouble } from '@/test-support/billing-double';
import { createStripeBillingConnector } from './stripe';
import type { BillingAdapter } from './types';

export * from './types';

export function createBillingConnector(
  mode: AdapterMode,
  emulated?: BillingAdapter,
): BillingAdapter {
  // The shared double, not a fresh one: Stripe keeps a workspace's
  // subscription and invoices across requests, and so does the emulation.
  // A per-call double made the W-74 retry a silent no-op — the Update-card
  // request's double had never seen the declined checkout (T9, W-74).
  if (mode === 'emulated') return emulated ?? sharedBillingDouble();
  // Decision 0006: Stripe Billing test mode in every environment. The env
  // carries the key under either spelling (the workspace secret store's or
  // the platform's own).
  const key = getEnv().stripeSecretKey;
  if (!key) {
    throw new AdapterNotImplementedError('Stripe Billing (no test-mode key configured)', mode);
  }
  return createStripeBillingConnector(key);
}
