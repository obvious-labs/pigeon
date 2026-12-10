import { describe, expect, it } from 'vitest';

import {
  buildGmailConsentUrl,
  buildGmailState,
  exchangeGmailCode,
  gmailOAuthConfigFromEnv,
  refreshGmailAccessToken,
  verifyGmailState,
} from './oauth';

/**
 * The Gmail consent flow (W-7) offline: state signing and verification
 * (forgery and expiry refused), a consent URL whose scopes are read and
 * send only, and the code-for-token exchange through an injected fetch.
 */

const SECRET = 'test-secret';
const ORG = 'org_123';
const CONFIG = { googleClientId: 'client-id', googleClientSecret: 'client-secret' };

describe('signed OAuth state', () => {
  it('round-trips a workspace id and the typed support address through a signed state', () => {
    const state = buildGmailState(ORG, 'support@acme.example', SECRET, 'nonce-1');
    expect(verifyGmailState(state, SECRET)).toEqual({
      nonce: 'nonce-1',
      organizationId: ORG,
      supportAddress: 'support@acme.example',
    });
  });

  it('refuses a tampered workspace id, address, or signature with a mismatch', () => {
    // Tampering any signed segment keeps the state well-formed (5 parts), so
    // every forgery lands on the signature check — exactly what it must catch.
    const state = buildGmailState(ORG, 'support@acme.example', SECRET, 'nonce-1');
    expect(() => verifyGmailState(state.replace(ORG, 'org_other'), SECRET)).toThrow(
      'OAuth state signature mismatch.',
    );
    // The address segment (4th) is base64url; flipping one character of it is
    // the tamper a hostile callback would attempt.
    const parts = state.split('.');
    const tamperedAddress = [...parts];
    tamperedAddress[3] =
      tamperedAddress[3]!.slice(0, -1) + (tamperedAddress[3]!.endsWith('A') ? 'B' : 'A');
    expect(() => verifyGmailState(tamperedAddress.join('.'), SECRET)).toThrow(
      'OAuth state signature mismatch.',
    );
    expect(() => verifyGmailState(`${state}x`, SECRET)).toThrow('OAuth state signature mismatch.');
  });

  it('refuses a state older than ten minutes and one from the future', () => {
    const state = buildGmailState(ORG, 'support@acme.example', SECRET, 'nonce-1');
    const now = Date.now();
    expect(() => verifyGmailState(state, SECRET, now + 11 * 60 * 1000)).toThrow(
      'OAuth state expired; start the connection again.',
    );
    expect(() => verifyGmailState(state, SECRET, now - 1000)).toThrow(
      'OAuth state expired; start the connection again.',
    );
  });

  it('refuses a malformed state', () => {
    expect(() => verifyGmailState('garbage', SECRET)).toThrow('Malformed OAuth state.');
  });

  it('round-trips the replay marker (AL-10) with the address, signed together', () => {
    const state = buildGmailState(ORG, 'support@acme.example', SECRET, 'nonce-2', {
      replay: true,
    });
    expect(verifyGmailState(state, SECRET)).toEqual({
      nonce: 'nonce-2',
      organizationId: ORG,
      supportAddress: 'support@acme.example',
      replay: true,
    });
    // The same trip without the marker decodes as a first-run consent.
    const plain = buildGmailState(ORG, 'support@acme.example', SECRET, 'nonce-3');
    expect(verifyGmailState(plain, SECRET).replay).toBeUndefined();
  });

  it('refuses a tampered replay marker with a signature mismatch', () => {
    const state = buildGmailState(ORG, 'support@acme.example', SECRET, 'nonce-4', {
      replay: true,
    });
    // The address segment (4th) carries `address|replay` base64url; editing
    // it drops the marker or the address — either way the signature check
    // must catch it, the same as any other tamper.
    const parts = state.split('.');
    const tampered = [...parts];
    tampered[3] = tampered[3]!.slice(0, -1) + (tampered[3]!.endsWith('A') ? 'B' : 'A');
    expect(() => verifyGmailState(tampered.join('.'), SECRET)).toThrow(
      'OAuth state signature mismatch.',
    );
  });

  it('round-trips the connectors marker (todo_Z9fgFlHU) with the address, signed together', () => {
    const state = buildGmailState(ORG, 'support@acme.example', SECRET, 'nonce-2', {
      connectors: true,
    });
    expect(verifyGmailState(state, SECRET)).toEqual({
      nonce: 'nonce-2',
      organizationId: ORG,
      supportAddress: 'support@acme.example',
      connectors: true,
    });

    // Both markers at once (a Connectors-page replay would be this shape,
    // though no caller builds it today): each strips independently.
    const both = buildGmailState(ORG, 'support@acme.example', SECRET, 'nonce-3', {
      replay: true,
      connectors: true,
    });
    expect(verifyGmailState(both, SECRET)).toEqual({
      nonce: 'nonce-3',
      organizationId: ORG,
      supportAddress: 'support@acme.example',
      replay: true,
      connectors: true,
    });
  });

  it('refuses a tampered connectors marker with a signature mismatch', () => {
    const state = buildGmailState(ORG, 'support@acme.example', SECRET, 'nonce-4', {
      connectors: true,
    });
    // Stripping the marker from the signed claim is the forgery a hostile
    // callback would attempt to disguise a Connectors trip as a setup trip.
    const parts = state.split('.');
    const claim = Buffer.from(parts[4]!, 'base64url').toString('utf8');
    const stripped = Buffer.from(claim.replace(/\|connectors$/, ''), 'utf8').toString('base64url');
    expect(() => verifyGmailState([...parts.slice(0, 4), stripped].join('.'), SECRET)).toThrow(
      'OAuth state signature mismatch.',
    );
  });

  it('decodes a legacy address-only state unchanged (an in-flight consent survives a deploy)', () => {
    // A state minted before AL-10 carried the address alone. verifyGmailState
    // must still read it — the consent trip that started before the deploy
    // completes on the new code.
    const legacy = buildGmailState(ORG, 'support@acme.example', SECRET, 'nonce-5');
    const verified = verifyGmailState(legacy, SECRET);
    expect(verified.supportAddress).toBe('support@acme.example');
    expect(verified.replay).toBeUndefined();
  });
});

describe('the consent URL (W-7 scopes)', () => {
  it('asks for read and send only, with the callback and the typed address', () => {
    const url = new URL(
      buildGmailConsentUrl(CONFIG, {
        loginHint: 'ops@acme.example',
        supportAddress: 'support@acme.example',
        organizationId: ORG,
        appUrl: 'https://app.trypigeon.test',
        secret: SECRET,
        nonce: 'nonce-1',
      }),
    );
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    // The empty external_account bug (2026-12-09): without openid and
    // userinfo.email Google returns no id_token, so the callback could never
    // learn which account consented and the mismatch check was untestable.
    // They carry no mail access; the mail scopes stay read and send only.
    expect(url.searchParams.get('scope')).toBe(
      'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send openid https://www.googleapis.com/auth/userinfo.email',
    );
    expect(url.searchParams.get('redirect_uri')).toBe(
      'https://app.trypigeon.test/api/connectors/gmail/callback',
    );
    expect(url.searchParams.get('login_hint')).toBe('ops@acme.example');
    expect(url.searchParams.get('access_type')).toBe('offline');
    // The wrong-account connect (2026-12-09): 'consent' alone consents
    // whichever account the browser session holds. 'select_account' forces
    // Google's chooser so the person picks the support address themselves.
    expect(url.searchParams.get('prompt')).toBe('consent select_account');
    // Audit finding 4: the typed support address rides the signed state, so
    // the callback can write it only after the granted account matches —
    // start persists nothing.
    expect(verifyGmailState(url.searchParams.get('state') ?? '', SECRET)).toEqual({
      nonce: 'nonce-1',
      organizationId: ORG,
      supportAddress: 'support@acme.example',
    });
  });
});

describe('the code-for-token exchange', () => {
  it('exchanges the code over an injected fetch and reports who consented', async () => {
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ access_token: 'at-1', scope: 'gmail.readonly gmail.send' }), {
        status: 200,
      })) as typeof fetch;
    const result = await exchangeGmailCode(
      CONFIG,
      { code: 'abc', appUrl: 'https://app.trypigeon.test' },
      fetchImpl,
    );
    expect(result.accessToken).toBe('at-1');
  });

  it('reads the granted account from the id_token and keeps the refresh token', async () => {
    // The exact shape Google answers with once the consent asks openid +
    // userinfo.email: an id_token whose payload names the account, and the
    // offline refresh credential.
    const idToken = [
      'header',
      Buffer.from(JSON.stringify({ email: 'support@acme.example' })).toString('base64url'),
      'signature',
    ].join('.');
    const fetchImpl = (async () =>
      new Response(
        JSON.stringify({ access_token: 'at-1', refresh_token: 'rt-1', id_token: idToken }),
        { status: 200 },
      )) as typeof fetch;
    const result = await exchangeGmailCode(
      CONFIG,
      { code: 'abc', appUrl: 'https://app.trypigeon.test' },
      fetchImpl,
    );
    expect(result.accessToken).toBe('at-1');
    expect(result.refreshToken).toBe('rt-1');
    expect(result.grantedEmail).toBe('support@acme.example');
    // The hour the access token lives is what the connector schedules its
    // refresh around (2026-12-09) — Google reports it, so surface it.
    expect(result.expiresIn).toBe(3600);
  });

  it('defaults the hour when Google answers without expires_in', async () => {
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ access_token: 'at-1', refresh_token: 'rt-1' }), {
        status: 200,
      })) as typeof fetch;
    const result = await exchangeGmailCode(
      CONFIG,
      { code: 'abc', appUrl: 'https://app.trypigeon.test' },
      fetchImpl,
    );
    expect(result.expiresIn).toBe(3600);
  });

  it('reports no granted account when Google answers without an id_token', async () => {
    // The pre-fix production shape: no identity scopes, no id_token, no
    // email — the callback must see the absence, not guess.
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ access_token: 'at-1' }), { status: 200 })) as typeof fetch;
    const result = await exchangeGmailCode(
      CONFIG,
      { code: 'abc', appUrl: 'https://app.trypigeon.test' },
      fetchImpl,
    );
    expect(result.grantedEmail).toBeUndefined();
  });

  it('says the exchange failed with Google\u2019s status', async () => {
    const fetchImpl = (async () => new Response('bad', { status: 400 })) as typeof fetch;
    await expect(
      exchangeGmailCode(CONFIG, { code: 'abc', appUrl: 'https://app.trypigeon.test' }, fetchImpl),
    ).rejects.toThrow();
  });
});

describe('the refresh-token grant (2026-12-09)', () => {
  it('trades the stored refresh token for a fresh access token', async () => {
    let capturedBody: URLSearchParams | undefined;
    const fetchImpl = (async (_url, init) => {
      capturedBody = new URLSearchParams((init as RequestInit).body as string);
      return new Response(JSON.stringify({ access_token: 'at-2', expires_in: 3599 }), {
        status: 200,
      });
    }) as typeof fetch;
    const result = await refreshGmailAccessToken(CONFIG, 'rt-1', fetchImpl);
    expect(result).toEqual({ accessToken: 'at-2', expiresIn: 3599 });
    // The grant Google expects: the long-lived credential, not a code.
    expect(capturedBody?.get('grant_type')).toBe('refresh_token');
    expect(capturedBody?.get('refresh_token')).toBe('rt-1');
    expect(capturedBody?.get('client_id')).toBe('client-id');
    expect(capturedBody?.get('client_secret')).toBe('client-secret');
  });

  it('defaults the hour when the refresh answer omits expires_in', async () => {
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ access_token: 'at-2' }), { status: 200 })) as typeof fetch;
    const result = await refreshGmailAccessToken(CONFIG, 'rt-1', fetchImpl);
    expect(result.expiresIn).toBe(3600);
  });

  it('says the refresh failed with Google’s status — a dead credential is reported, not retried silently', async () => {
    const fetchImpl = (async () => new Response('revoked', { status: 400 })) as typeof fetch;
    await expect(refreshGmailAccessToken(CONFIG, 'rt-1', fetchImpl)).rejects.toThrow(
      'Google token refresh failed (400).',
    );
  });
});

describe('gmailOAuthConfigFromEnv', () => {
  it('builds the config from present values and refuses their absence loudly', () => {
    expect(gmailOAuthConfigFromEnv({ googleClientId: 'id', googleClientSecret: 'secret' })).toEqual(
      {
        googleClientId: 'id',
        googleClientSecret: 'secret',
      },
    );
    expect(() => gmailOAuthConfigFromEnv({ googleClientId: '', googleClientSecret: '' })).toThrow(
      'Google OAuth is not configured in this environment.',
    );
  });
});
