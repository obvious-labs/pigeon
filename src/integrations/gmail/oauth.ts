/**
 * The Gmail consent flow (W-7): build the Google consent URL with the
 * read-and-send scopes, sign the anti-forgery state, and exchange the code
 * for a token. Decision 0008: scopes are read and send only, for the one
 * connected support address. The identity scopes (openid, userinfo.email)
 * carry no mail access — they exist so Google reports WHICH account
 * consented, the account the mismatch check verifies (2026-12-09).
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

import type { Env } from '@/env';
import { fetchWithDeadline } from '../deadline';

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
  /** The signed-in workspace's id, bound into the state. */
  organizationId: string;
  appUrl: string;
  secret: string;
  /** For tests: a fixed nonce instead of a random one. */
  nonce?: string;
}

/** One signed state: nonce, workspace, age. The HMAC stops forged states. */
export function buildGmailState(organizationId: string, secret: string, nonce?: string): string {
  const value = nonce ?? randomNonce();
  const issuedAt = Date.now().toString(36);
  const payload = `${value}.${organizationId}.${issuedAt}`;
  const signature = signPayload(payload, secret);
  return `${payload}.${signature}`;
}

export interface VerifiedGmailState {
  nonce: string;
  organizationId: string;
}

/**
 * Verifies signature and age (ten minutes). Throws with the reason instead of
 * returning null, so the callback can tell the user state expired versus was
 * rejected.
 */
export function verifyGmailState(
  state: string,
  secret: string,
  now = Date.now(),
): VerifiedGmailState {
  const parts = state.split('.');
  if (parts.length !== 4) {
    throw new Error('Malformed OAuth state.');
  }
  const [nonce, organizationId, issuedAt, signature] = parts;
  if (!nonce || !organizationId || !issuedAt || !signature) {
    throw new Error('Malformed OAuth state.');
  }
  const expected = signPayload(`${nonce}.${organizationId}.${issuedAt}`, secret);
  // timingSafeEqual demands equal buffer lengths; a tampered state usually
  // has a different length, and a different length is itself a mismatch.
  // Gate the safe compare on it so every forgery gets the same sentence.
  const presented = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (presented.length !== expectedBuffer.length || !timingSafeEqual(presented, expectedBuffer)) {
    throw new Error('OAuth state signature mismatch.');
  }
  const ageMs = now - parseInt(issuedAt, 36);
  if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs > 10 * 60 * 1000) {
    throw new Error('OAuth state expired; start the connection again.');
  }
  return { nonce, organizationId };
}

function signPayload(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

function randomNonce(): string {
  return crypto.randomUUID();
}

/** The consent URL Google should receive — scopes say read and send, nothing more. */
export function buildGmailConsentUrl(config: GmailOAuthConfig, options: ConsentUrlOptions): string {
  const state = buildGmailState(options.organizationId, options.secret, options.nonce);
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
  };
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
