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
import { createBillingDouble } from '@/test-support/billing-double';
import { createStripeBillingConnector } from './stripe';
import type { BillingAdapter } from './types';

export * from './types';

export function createBillingConnector(
  mode: AdapterMode,
  emulated?: BillingAdapter,
): BillingAdapter {
  if (mode === 'emulated') return emulated ?? createBillingDouble();
  // Decision 0006: Stripe Billing test mode in every environment. The env
  // carries the key under either spelling (the workspace secret store's or
  // the platform's own).
  const key = getEnv().stripeSecretKey;
  if (!key) {
    throw new AdapterNotImplementedError('Stripe Billing (no test-mode key configured)', mode);
  }
  return createStripeBillingConnector(key);
}
