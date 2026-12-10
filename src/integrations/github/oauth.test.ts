import { describe, expect, it } from 'vitest';

import { accessibleGithubInstallation, exchangeGithubUserCode } from './oauth';

/**
 * The GitHub connect flow's user-authorization proof offline: the user-code
 * exchange through an injected fetch, and the /user/installations gate that
 * decides whether the signed-in user may connect an installation.
 */

const CONFIG = { clientId: 'client-id', clientSecret: 'client-secret' };

function fetchJson(body: unknown, status = 200): typeof fetch {
  return (async () => Response.json(body, { status })) as unknown as typeof fetch;
}

describe('exchangeGithubUserCode', () => {
  it('exchanges the code at the OAuth token endpoint with the credentials in the body', async () => {
    let seen: { url: string; init: RequestInit | undefined } | undefined;
    const fetchImpl = (async (url: RequestInfo | URL, init?: RequestInit) => {
      seen = { url: String(url), init };
      return Response.json({ access_token: 'user-token' });
    }) as typeof fetch;
    const result = await exchangeGithubUserCode(CONFIG, { code: 'the-code', fetchImpl });
    expect(result).toEqual({ userToken: 'user-token' });
    // Regression: api.github.com/applications/{client_id}/token checks or
    // resets an existing token and 422s on a user code — the exchange
    // belongs to github.com/login/oauth/access_token.
    expect(seen?.url).toBe('https://github.com/login/oauth/access_token');
    expect(JSON.parse(String(seen?.init?.body))).toEqual({
      client_id: 'client-id',
      client_secret: 'client-secret',
      code: 'the-code',
    });
    expect(new Headers(seen?.init?.headers).get('accept')).toBe('application/json');
  });

  it('refuses a code GitHub rejects with the web-flow error shape', async () => {
    // login/oauth/access_token reports failure inside a 200 response.
    const fetchImpl = fetchJson(
      { error: 'bad_verification_code', error_description: 'The code is not valid.' },
      200,
    );
    await expect(exchangeGithubUserCode(CONFIG, { code: 'stale', fetchImpl })).rejects.toThrow(
      'GitHub refused the user authorization: The code is not valid.',
    );
  });
});

describe('accessibleGithubInstallation', () => {
  it('answers accessible with the real account login only when GitHub lists the installation', async () => {
    const fetchImpl = fetchJson({
      installations: [
        { id: 12345, account: { login: 'imanipigeon' } },
        { id: 67890, account: { login: 'someone-else' } },
      ],
    });
    await expect(
      accessibleGithubInstallation({
        userToken: 'user-token',
        installationId: '12345',
        fetchImpl,
      }),
    ).resolves.toEqual({ accessible: true, accountLogin: 'imanipigeon' });
    await expect(
      accessibleGithubInstallation({
        userToken: 'user-token',
        installationId: '99999',
        attempts: 1,
        fetchImpl,
      }),
    ).resolves.toEqual({ accessible: false });
  });

  it('refuses to answer when GitHub rejects the listing', async () => {
    const fetchImpl = fetchJson({ message: 'Bad credentials' }, 401);
    await expect(
      accessibleGithubInstallation({
        userToken: 'user-token',
        installationId: '12345',
        fetchImpl,
      }),
    ).rejects.toThrow('GitHub refused the installation check (HTTP 401).');
  });

  it('retries a not-listed answer while a fresh installation propagates', async () => {
    // The run-4 production signature: the check ran ~1s after the install
    // and saw nothing, while the same installation listed fine minutes
    // later. A listing that fills in between attempts connects instead of
    // failing the trip for good.
    let calls = 0;
    const fetchImpl = (async () => {
      calls += 1;
      return Response.json(
        calls < 3
          ? { installations: [] }
          : { installations: [{ id: 12345, account: { login: 'imanipigeon' } }] },
      );
    }) as unknown as typeof fetch;
    await expect(
      accessibleGithubInstallation({
        userToken: 'user-token',
        installationId: '12345',
        retryDelayMs: 0,
        fetchImpl,
      }),
    ).resolves.toEqual({ accessible: true, accountLogin: 'imanipigeon' });
    expect(calls).toBe(3);
  });

  it('answers not accessible after the retries, not on the first miss', async () => {
    let calls = 0;
    const fetchImpl = (async () => {
      calls += 1;
      return Response.json({ installations: [] });
    }) as unknown as typeof fetch;
    await expect(
      accessibleGithubInstallation({
        userToken: 'user-token',
        installationId: '12345',
        retryDelayMs: 0,
        fetchImpl,
      }),
    ).resolves.toEqual({ accessible: false });
    expect(calls).toBe(3);
  });
});
