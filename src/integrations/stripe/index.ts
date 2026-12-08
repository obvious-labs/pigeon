import { AdapterNotImplementedError } from '../errors';
import { type AdapterMode } from '../modes';
import { createStripeDouble } from '@/test-support/stripe-double';
import type { StripeConnector } from './types';

/**
 * Mode dispatch (decision 0008): emulated is the default everywhere but a
 * production deploy. The emulated connector is the scripted double from
 * src/test-support — test mode only, ever (W-54). The real Stripe adapter
 * arrives with its connection package.
 */
export function createStripeConnector(
  mode: AdapterMode,
  emulated?: StripeConnector,
): StripeConnector {
  if (mode === 'emulated') return emulated ?? createStripeDouble();
  throw new AdapterNotImplementedError('Stripe', mode);
}
