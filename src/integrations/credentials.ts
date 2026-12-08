import { CredentialModeError } from './errors';
import { type AdapterMode } from './modes';

/** Key prefixes that mark a credential as live/production money or data. */
const LIVE_CREDENTIAL_PREFIXES = ['sk_live_', 'pk_live_', 're_live_'] as const;

/** Key prefixes that mark a credential as a test-mode credential. */
const TEST_CREDENTIAL_PREFIXES = ['sk_test_', 'pk_test_', 're_test_'] as const;

/**
 * The adapter-level credential guard. src/env.ts guards the process
 * environment at startup; this guards the adapter boundary, where credentials
 * also arrive at runtime — connecting a Stripe account (W-54), swapping an
 * API key. No live credential outside production, no test credential inside it.
 */
export function assertCredentialsForMode(
  provider: string,
  credentials: Record<string, string | undefined>,
  mode: AdapterMode,
): void {
  for (const [name, value] of Object.entries(credentials)) {
    if (value === undefined || value === '') continue;

    const live = LIVE_CREDENTIAL_PREFIXES.find((prefix) => value.startsWith(prefix));
    if (live && mode !== 'production') {
      throw new CredentialModeError(
        `${provider}: live credential ${name} (prefix ${live}) is set while the adapter mode is ${mode}.`,
      );
    }

    const test = TEST_CREDENTIAL_PREFIXES.find((prefix) => value.startsWith(prefix));
    if (test && mode === 'production') {
      throw new CredentialModeError(
        `${provider}: test credential ${name} (prefix ${test}) is set in production.`,
      );
    }
  }
}
