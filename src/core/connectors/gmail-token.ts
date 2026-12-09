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
import { updateConnectorToken } from '@/data-access/setup';
import type { ConnectorRow } from '@/data-access/setup';
import type { AnyDb } from '@/data-access/types';
import {
  gmailOAuthConfigFromEnv,
  refreshGmailAccessToken,
  type GmailOAuthConfig,
} from '@/integrations/gmail/oauth';

/** Google's answer is still in flight and clocks drift — refresh five minutes early. */
const REFRESH_MARGIN_MS = 5 * 60 * 1000;

export interface FreshGmailTokenOptions {
  /** Tests pin the clock instead of sleeping out the hour. */
  now?: Date;
  fetchImpl?: typeof fetch;
  /** Tests inject the OAuth config; production reads validated env. */
  config?: GmailOAuthConfig;
}

/**
 * The access token to use for this connection right now, or undefined when
 * the row holds none (the caller's existing not-connected / missing-token
 * handling covers that). A refresh that Google refuses propagates — a dead
 * credential is a send failure to report, never a silent stale retry.
 */
export async function ensureFreshGmailToken(
  db: AnyDb,
  connection: ConnectorRow | undefined,
  options: FreshGmailTokenOptions = {},
): Promise<string | undefined> {
  const stored = connection?.accessToken;
  if (!connection || !stored) return undefined;
  const now = options.now ?? new Date();
  const expiresAt = connection.accessTokenExpiresAt;
  // Rows from before the expiry column exist: expiry unknown, not known
  // bad — use the token until a Gmail call says otherwise.
  if (expiresAt && now.getTime() < expiresAt.getTime() - REFRESH_MARGIN_MS) {
    return stored;
  }
  if (!connection.refreshToken) {
    // Google only returns the refresh token on the first consent (or with
    // prompt=consent); a re-consent that reissued none leaves the row
    // without one. Hand back the stored token so the failure, if it comes,
    // lands as an ordinary Gmail call failure — not a crash in the token path.
    return stored;
  }
  const config = options.config ?? gmailOAuthConfigFromEnv(getEnv());
  const refreshed = await refreshGmailAccessToken(
    config,
    connection.refreshToken,
    options.fetchImpl,
  );
  await updateConnectorToken(db, {
    organizationId: connection.organizationId,
    kind: connection.kind,
    accessToken: refreshed.accessToken,
    accessTokenExpiresAt: new Date(now.getTime() + refreshed.expiresIn * 1000),
  });
  return refreshed.accessToken;
}
