/**
 * The real Stripe adapter (W-54): validates a pasted restricted test key
 * against the Stripe REST API before the connector records a connection.
 * Test mode only, ever; a live key is refused before any request leaves.
 * fetch is injected so tests run offline.
 */
import { fetchWithDeadline } from '../deadline';
import {
  STRIPE_BAD_KEY_COPY,
  STRIPE_LIVE_ACCOUNT_COPY,
  STRIPE_SECRET_KEY_COPY,
  classifyStripeKey,
} from './keys';
import type { StripeConnectResult, StripeConnector } from './types';

export interface StripeRealOptions {
  fetchImpl?: typeof fetch;
}

const STRIPE_API_BASE = 'https://api.stripe.com/v1';
const STRIPE_TIMEOUT_MS = 10_000;

export function createStripeRealConnector(options: StripeRealOptions = {}): StripeConnector {
  const doFetch = options.fetchImpl ?? fetch;

  async function connect(accountKey: string): Promise<StripeConnectResult> {
    const shape = classifyStripeKey(accountKey);
    if (shape === 'live') {
      return { ok: false, code: 'live_account', reason: STRIPE_LIVE_ACCOUNT_COPY };
    }
    if (shape === 'secret_test') {
      return { ok: false, code: 'secret_key', reason: STRIPE_SECRET_KEY_COPY };
    }
    if (shape !== 'restricted_test') {
      return { ok: false, code: 'bad_key', reason: STRIPE_BAD_KEY_COPY };
    }
    // The key's shape says test-restricted; the API call proves it works.
    // One read-only call with the key is the smallest honest check.
    try {
      const response = await fetchWithDeadline(
        doFetch,
        `${STRIPE_API_BASE}/charges?limit=1`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${accountKey}` },
        },
        STRIPE_TIMEOUT_MS,
        () => new Error('The Stripe request did not settle.'),
      );
      if (response.ok) return { ok: true, accountMode: 'test' };
      return {
        ok: false,
        code: 'bad_key',
        reason: STRIPE_BAD_KEY_COPY,
      };
    } catch {
      // A network failure is not a refusal: the key was never proven bad.
      return { ok: false, code: 'unreachable', reason: STRIPE_BAD_KEY_COPY };
    }
  }

  return {
    connect,
    // The Stripe read and refund REST paths ship with the Ami
    // billing-answer package, the first flow that consumes them. The
    // connectors page needs only connect (W-54).
    getCustomerSnapshot() {
      throw new Error(
        'The real Stripe read is not wired yet; it ships with the Ami billing-answer package.',
      );
    },
    createRefund() {
      throw new Error(
        'The real Stripe refund is not wired yet; it ships with the Ami billing-answer package.',
      );
    },
  };
}
