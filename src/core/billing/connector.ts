/**
 * The billing connector the app edges use (decision 0008): mode-dispatched
 * like every adapter, mirroring `defaultEmailConnector` in the team service
 * (the boundary lint rule forbids app files importing @/integrations/*).
 *
 * Emulated mode hands back the stateful double, so cancel, resume and retry
 * flows see the state a live Stripe subscription would carry. Preview falls
 * back to the same double while the Stripe connection package is unmerged —
 * a real adapter stops needing this the day it lands; production never
 * falls back.
 */
import { getEnv } from '@/env';
import { resolveAdapterMode } from '@/integrations/modes';
import { createBillingConnector } from '@/integrations/billing';
import { AdapterNotImplementedError } from '@/integrations/errors';
import type { BillingAdapter } from '@/integrations/billing/types';

export interface ResolvedBilling {
  billing: BillingAdapter;
  /** 'emulated' also when the mode's real adapter is not connected yet. */
  mode: 'emulated' | 'development' | 'production';
}

export async function defaultBillingConnector(): Promise<ResolvedBilling> {
  const mode = resolveAdapterMode(getEnv());
  if (mode === 'production') {
    return { billing: createBillingConnector(mode), mode };
  }
  try {
    return { billing: createBillingConnector(mode), mode };
  } catch (error) {
    if (!(error instanceof AdapterNotImplementedError)) throw error;
    // The Stripe Billing adapter arrives with its connection package; until
    // then a preview walks the flows against the emulated double, loudly.
    console.warn(
      `[billing] The Stripe Billing adapter is not connected for mode "${mode}"; walking the emulated double.`,
    );
  }
  return { billing: createBillingConnector('emulated'), mode: 'emulated' };
}
