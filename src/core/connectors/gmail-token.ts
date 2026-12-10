/**
 * The Gmail access token, fresh when it can be (2026-12-09). Google's
 * consent access token lives about an hour, so both token consumers —
 * the catch-all dispatch (`amiLiveConnectorsForOrganization`) and the
 * setup read — take their token through here: an unexpired one is used
 * as stored, an expired one is refreshed with the row's refresh token
 * and the new credential is written back. This is what makes the stored
 * refresh token (migration 0014) load-bearing instead of decorative.
 */
import { getEnv } from '@/env';
import type { AnyDb } from '@/data-access/types';
import {
  gmailOAuthConfigFromEnv,
  refreshGmailAccessToken,
  type GmailOAuthConfig,
} from '@/integrations/gmail/oauth';
import { readConnectorCredentials, saveRefreshedAccessToken } from './credentials';
import type { CredentialKeyEntry } from './crypto';

/** Google's answer is still in flight and clocks drift — refresh five minutes early. */
const REFRESH_MARGIN_MS = 5 * 60 * 1000;

export interface FreshGmailTokenOptions {
  /** Tests pin the clock instead of sleeping out the hour. */
  now?: Date;
  fetchImpl?: typeof fetch;
  /** Tests inject the OAuth config; production reads validated env. */
  config?: GmailOAuthConfig;
  /** Tests may override the credential key ring. */
  keys?: readonly CredentialKeyEntry[];
  /**
   * When true, propagate `CredentialDecryptionError` after marking the
   * connector `needs_attention` (used by explicit sync/setup paths).
   */
  throwOnDecryptionError?: boolean;
}

/**
 * The access token to use for this workspace's Gmail connection right now, or
 * undefined when the row is absent, not connected, holds no access token, or
 * fails decryption (unless `throwOnDecryptionError` is set). A refresh that
 * Google refuses propagates — a dead credential is a send failure to report,
 * never a silent stale retry.
 */
export async function ensureFreshGmailToken(
  db: AnyDb,
  organizationId: string,
  options: FreshGmailTokenOptions = {},
): Promise<string | undefined> {
  const credentials = await readConnectorCredentials(
    db,
    { organizationId, kind: 'gmail' },
    { keys: options.keys, throwOnDecryptionError: options.throwOnDecryptionError },
  );
  const stored = credentials?.accessToken;
  if (!credentials || !stored) return undefined;
  const now = options.now ?? new Date();
  const expiresAt = credentials.accessTokenExpiresAt;
  // Rows from before the expiry column exist: expiry unknown, not known
  // bad — use the token until a Gmail call says otherwise.
  if (expiresAt && now.getTime() < expiresAt.getTime() - REFRESH_MARGIN_MS) {
    return stored;
  }
  if (!credentials.refreshToken) {
    // Google only returns the refresh token on the first consent (or with
    // prompt=consent); a re-consent that reissued none leaves the row
    // without one. Hand back the stored token so the failure, if it comes,
    // lands as an ordinary Gmail call failure — not a crash in the token path.
    return stored;
  }
  const config = options.config ?? gmailOAuthConfigFromEnv(getEnv());
  const refreshed = await refreshGmailAccessToken(
    config,
    credentials.refreshToken,
    options.fetchImpl,
  );
  await saveRefreshedAccessToken(
    db,
    {
      organizationId: credentials.organizationId,
      kind: credentials.kind,
      accessToken: refreshed.accessToken,
      accessTokenExpiresAt: new Date(now.getTime() + refreshed.expiresIn * 1000),
    },
    { keys: options.keys },
  );
  return refreshed.accessToken;
}
