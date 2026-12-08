/**
 * The billing adapter (decision 0006): Pigeon's own Stripe Billing, test
 * mode only in v1. Emulated mode is the stateful double from src/test-support
 * — the mode every test and CI run uses. The real Stripe Billing adapter
 * arrives with its connection package; it will hold the SECRET_STRIPE_TEST_SECRET_KEY
 * calls and the webhook signature verification.
 */
import { AdapterNotImplementedError } from '../errors';
import { type AdapterMode } from '../modes';
import { createBillingDouble } from '@/test-support/billing-double';
import type { BillingAdapter } from './types';

export * from './types';

export function createBillingConnector(
  mode: AdapterMode,
  emulated?: BillingAdapter,
): BillingAdapter {
  if (mode === 'emulated') return emulated ?? createBillingDouble();
  throw new AdapterNotImplementedError('Stripe Billing', mode);
}
