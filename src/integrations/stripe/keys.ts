/**
 * Stripe key classification and the W-54 refusal copy, shared by the double
 * and the real adapter so both refuse the same way with the same words. A
 * restricted test key (rk_test_) is the only key Pigeon accepts: test mode
 * only, ever (W-54), and a secret key can do far more than Pigeon needs.
 */

/** The exact W-54 sentence for a live account, shown by both adapters. */
export const STRIPE_LIVE_ACCOUNT_COPY = 'That Stripe account is live. Connect a test account.';

/** The W-54 sentence for a secret key, shown by both adapters. */
export const STRIPE_SECRET_KEY_COPY =
  'This is a secret key, which can do far more than Pigeon needs. Make a restricted key instead.';

/** The sentence when the key is not shaped like any Stripe key Pigeon knows. */
export const STRIPE_BAD_KEY_COPY =
  'Pigeon could not read that key. A restricted test key starts with rk_test_.';

/** The sentence when the key cannot read the account (no Accounts read scope, decision D-1). */
export const STRIPE_MISSING_PERMISSION_COPY =
  'That key cannot read the Stripe account. Enable the Accounts read permission on the key, then connect again.';

const LIVE_PREFIXES = ['sk_live_', 'pk_live_', 'rk_live_'];
const SECRET_TEST_PREFIXES = ['sk_test_'];

export type StripeKeyShape = 'live' | 'secret_test' | 'restricted_test' | 'unknown';

/** What a pasted key is by prefix, before any network call. */
export function classifyStripeKey(key: string): StripeKeyShape {
  if (LIVE_PREFIXES.some((prefix) => key.startsWith(prefix))) return 'live';
  if (SECRET_TEST_PREFIXES.some((prefix) => key.startsWith(prefix))) return 'secret_test';
  if (key.startsWith('rk_test_')) return 'restricted_test';
  return 'unknown';
}

/** A Stripe double must never be created from a live key. */
export function isLiveAccountKey(key: string): boolean {
  return classifyStripeKey(key) === 'live';
}
