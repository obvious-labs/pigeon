/**
 * The Gmail consent flow (W-7): build the Google consent URL with the
 * read-and-send scopes, sign the anti-forgery state, and exchange the code
 * for a token. Decision 0008: scopes are read and send only, for the one
 * connected support address. The identity scopes (openid, userinfo.email)
 * carry no mail access — they exist so Google reports WHICH account
 * consented, the account the mismatch check verifies (2026-12-09).
 */
import type { Env } from '@/env';
import { fetchWithDeadline } from '../deadline';
import { buildSignedState, verifySignedState } from '../signed-state';

const GMAIL_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  // Without these Google returns no id_token, so the callback could never
  // learn which account consented — the empty external_account bug
  // (2026-12-09). They carry no mail access.
  'openid',
  'https://www.googleapis.com/auth/userinfo.email',
] as const;

const GOOGLE_CONSENT_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';

/** Callback path, resolved against the app URL at request time. */
const GMAIL_CALLBACK_PATH = '/api/connectors/gmail/callback';

export interface GmailOAuthConfig {
  googleClientId: string;
  googleClientSecret: string;
}

export interface ConsentUrlOptions {
  /** The typed support address, passed as login_hint. */
  loginHint: string;
  /** The typed support address, bound into the signed state (audit finding 4). */
  supportAddress: string;
  /** The signed-in workspace's id, bound into the state. */
  organizationId: string;
  appUrl: string;
  secret: string;
  /** For tests: a fixed nonce instead of a random one. */
  nonce?: string;
  /** The consent trip began from a replayed wizard (AL-10); the callback
   * lands back on the replay, not the first-run flow. */
  replay?: boolean;
  /** The consent trip began on the Connectors page (todo_Z9fgFlHU); the
   * callback lands back on /connectors, never the setup wizard. */
  connectors?: boolean;
}

/** One signed state: nonce, workspace, typed address, age. The HMAC stops
 * forged states; the address rides signed so the callback can trust it (audit
 * finding 4 — start writes nothing, so the state is the only carrier).
 *
 * The replay marker (AL-10) rides the same claim: setup's Connect step is
 * the consent trip when the workspace is replaying the wizard, and the
 * callback must land the browser back on the replay, not the first-run
 * flow. Google's registered redirect URI cannot grow a query parameter,
 * so the marker travels signed, exactly like the address it joins.
 *
 * The claim is the base64url of `address[|replay][|connectors]` — the
 * markers are encoded INSIDE the base64url (base64url's alphabet holds no
 * bar, so a raw one in the claim would fail the state verifier's alphabet
 * check). Legacy address-only states decode unchanged.
 *
 * The connectors marker (the Dec 10 session-takeover defect, todo_Z9fgFlHU)
 * rides the same claim: a consent trip begun on the Connectors page is not
 * a setup trip, and the callback must return the person to /connectors —
 * with the honest failure on a refusal — instead of dropping them into the
 * setup wizard. Google's registered redirect URI cannot grow a query
 * parameter, so the marker travels signed, exactly like the address it
 * joins.
 *
 * Marker order is fixed: replay first (the legacy suffix), connectors
 * second. The markers are parsed back in reverse order.
 */
const REPLAY_CLAIM_SUFFIX = '|replay';
const CONNECTORS_CLAIM_SUFFIX = '|connectors';

export function buildGmailState(
  organizationId: string,
  supportAddress: string,
  secret: string,
  nonce?: string,
  options?: { replay?: boolean; connectors?: boolean },
): string {
  // The markers ride inside the encoded claim: base64url never emits a bar,
  // so the encoded text cannot be confused with a legacy address-only claim.
  let claim = supportAddress;
  if (options?.replay) claim += REPLAY_CLAIM_SUFFIX;
  if (options?.connectors) claim += CONNECTORS_CLAIM_SUFFIX;
  return buildSignedState(
    organizationId,
    secret,
    nonce,
    Buffer.from(claim, 'utf8').toString('base64url'),
  );
}

export interface VerifiedGmailState {
  nonce: string;
  organizationId: string;
  /** The typed support address, as bound at consent start. */
  supportAddress?: string;
  /** True when the consent trip began from a replayed wizard (AL-10). */
  replay?: boolean;
  /** True when the consent trip began on the Connectors page, not setup
   * (todo_Z9fgFlHU): the callback returns to /connectors, never the wizard. */
  connectors?: boolean;
}

/**
 * The anti-forgery state rides the shared signed-state scheme, the one the
 * GitHub connect flow uses too; the Gmail flow binds the typed support
 * address as the signed claim and decodes it back out. A legacy state
 * (address only, pre-AL-10) decodes with replay undefined — an in-flight
 * consent from before a deploy still completes.
 */
export function verifyGmailState(
  state: string,
  secret: string,
  now = Date.now(),
): VerifiedGmailState {
  const verified = verifySignedState(state, secret, now);
  const decoded = verified.claim
    ? Buffer.from(verified.claim, 'base64url').toString('utf8')
    : undefined;
  // The markers strip in reverse order of how they were appended: the
  // connectors marker (added second) peels off first, then the replay one.
  const connectors = decoded?.endsWith(CONNECTORS_CLAIM_SUFFIX) ?? false;
  const withoutConnectors =
    connectors && decoded !== undefined
      ? decoded.slice(0, -CONNECTORS_CLAIM_SUFFIX.length)
      : decoded;
  const replay = withoutConnectors?.endsWith(REPLAY_CLAIM_SUFFIX) ?? false;
  const supportAddress =
    withoutConnectors === undefined
      ? undefined
      : replay
        ? withoutConnectors.slice(0, -REPLAY_CLAIM_SUFFIX.length)
        : withoutConnectors;
  return {
    nonce: verified.nonce,
    organizationId: verified.organizationId,
    supportAddress,
    replay: replay || undefined,
    connectors: connectors || undefined,
  };
}

/** The consent URL Google should receive — scopes say read and send, nothing more. */
export function buildGmailConsentUrl(config: GmailOAuthConfig, options: ConsentUrlOptions): string {
  const state = buildGmailState(
    options.organizationId,
    options.supportAddress,
    options.secret,
    options.nonce,
    { replay: options.replay, connectors: options.connectors },
  );
  const params = new URLSearchParams({
    client_id: config.googleClientId,
    redirect_uri: joinUrl(options.appUrl, GMAIL_CALLBACK_PATH),
    response_type: 'code',
    scope: GMAIL_SCOPES.join(' '),
    access_type: 'offline',
    // 'consent' alone still consents whichever account the browser session
    // holds — the silent wrong-account connect (2026-12-09). 'select_account'
    // forces Google's chooser so the person picks the support address.
    prompt: 'consent select_account',
    login_hint: options.loginHint,
    state,
  });
  return `${GOOGLE_CONSENT_URL}?${params.toString()}`;
}

export interface GmailTokenResult {
  accessToken: string;
  /** Who consented, as Google reports it — recorded as the connector's account. */
  grantedEmail?: string;
  /** Google's long-lived credential, returned because the consent asks offline access. */
  refreshToken?: string;
  /** Seconds the access token lives (Google's token endpoint reports it; ~3600). */
  expiresIn: number;
}

/** The code-for-token exchange. fetch is injected so tests need no network. */
export async function exchangeGmailCode(
  config: GmailOAuthConfig,
  request: { code: string; appUrl: string },
  fetchImpl: typeof fetch = fetch,
): Promise<GmailTokenResult> {
  // The consent callback awaits this exchange; a hung Google call must
  // reject, not hold the route open until the function is killed (T7).
  const response = await fetchWithDeadline(
    fetchImpl,
    GOOGLE_TOKEN_URL,
    {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: request.code,
        client_id: config.googleClientId,
        client_secret: config.googleClientSecret,
        redirect_uri: joinUrl(request.appUrl, GMAIL_CALLBACK_PATH),
        grant_type: 'authorization_code',
      }),
    },
    10_000,
    () => new Error('Google token exchange did not answer within 10s.'),
  );
  if (!response.ok) {
    throw new Error(`Google token exchange failed (${response.status}).`);
  }
  const body = (await response.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error?: string;
    id_token?: string;
  };
  if (!body.access_token) {
    throw new Error(
      `Google token exchange returned no access token${body.error ? `: ${body.error}` : '.'}`,
    );
  }
  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token,
    grantedEmail: decodeIdTokenEmail(body.id_token),
    // Google always reports it for the token grant; 3600 is its documented
    // value, kept as the floor so an omitted field never stores a token
    // that looks immortal.
    expiresIn: body.expires_in ?? 3600,
  };
}

/** The refreshed credential: a new short-lived access token, same lifetime shape. */
export interface GmailRefreshResult {
  accessToken: string;
  expiresIn: number;
}

/**
 * Trades the stored refresh token for a fresh access token once the old one
 * has run out (2026-12-09: without this the stored Gmail token died about an
 * hour after consent and the connector silently stopped working same-day).
 * Google does not rotate the refresh token on this grant, so the caller keeps
 * the one it has. fetch is injected so tests need no network.
 */
export async function refreshGmailAccessToken(
  config: GmailOAuthConfig,
  refreshToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<GmailRefreshResult> {
  const response = await fetchWithDeadline(
    fetchImpl,
    GOOGLE_TOKEN_URL,
    {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        refresh_token: refreshToken,
        client_id: config.googleClientId,
        client_secret: config.googleClientSecret,
        grant_type: 'refresh_token',
      }),
    },
    10_000,
    () => new Error('Google token refresh did not answer within 10s.'),
  );
  if (!response.ok) {
    throw new Error(`Google token refresh failed (${response.status}).`);
  }
  const body = (await response.json()) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
  };
  if (!body.access_token) {
    throw new Error(
      `Google token refresh returned no access token${body.error ? `: ${body.error}` : '.'}`,
    );
  }
  return { accessToken: body.access_token, expiresIn: body.expires_in ?? 3600 };
}

/** Reads email out of the id_token payload (unverified here; Google just minted it). */
function decodeIdTokenEmail(idToken?: string): string | undefined {
  if (!idToken) return undefined;
  const payload = idToken.split('.')[1];
  if (!payload) return undefined;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      email?: string;
    };
    return parsed.email;
  } catch {
    return undefined;
  }
}

function joinUrl(appUrl: string, path: string): string {
  return `${appUrl.replace(/\/$/, '')}${path}`;
}

/** The config the callback and consent builders need, from validated env only. */
export function gmailOAuthConfigFromEnv(
  env: Pick<Env, 'googleClientId' | 'googleClientSecret'>,
): GmailOAuthConfig {
  if (!env.googleClientId || !env.googleClientSecret) {
    throw new Error('Google OAuth is not configured in this environment.');
  }
  return { googleClientId: env.googleClientId, googleClientSecret: env.googleClientSecret };
}
