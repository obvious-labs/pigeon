import { AdapterNotImplementedError } from '../errors';
import { type AdapterMode } from '../modes';
import { createStripeDouble } from '@/test-support/stripe-double';
import { createStripeRealConnector } from './real';
import type { StripeConnector } from './types';

/**
 * Mode dispatch (decision 0008): emulated is the default everywhere but a
 * deployed environment. The emulated connector is the scripted double from
 * src/test-support — test mode only, ever (W-54). In development and
 * production the real adapter validates the pasted restricted key against
 * the Stripe API before anything is recorded.
 */
export function createStripeConnector(
  mode: AdapterMode,
  emulated?: StripeConnector,
): StripeConnector {
  if (mode === 'emulated') return emulated ?? createStripeDouble();
  return createStripeRealConnector();
}
