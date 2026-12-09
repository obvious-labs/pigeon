import { describe, expect, it } from 'vitest';

import { exchangeGithubUserCode, userCanAccessGithubInstallation } from './oauth';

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
  it('exchanges the code for a user token with Basic auth over the client credentials', async () => {
    let seen: { url: string; authorization: string | undefined; code: unknown } | undefined;
    const fetchImpl = (async (url: RequestInfo | URL, init?: RequestInit) => {
      seen = {
        url: String(url),
        authorization: new Headers(init?.headers).get('authorization') ?? undefined,
        code: JSON.parse(String(init?.body)),
      };
      return Response.json({ access_token: 'user-token' });
    }) as typeof fetch;
    const result = await exchangeGithubUserCode(CONFIG, { code: 'the-code', fetchImpl });
    expect(result).toEqual({ userToken: 'user-token' });
    expect(seen?.url).toBe('https://api.github.com/applications/client-id/token');
    expect(seen?.authorization).toBe(
      `Basic ${Buffer.from('client-id:client-secret').toString('base64')}`,
    );
  });

  it('refuses a code GitHub rejects', async () => {
    const fetchImpl = fetchJson({ error_description: 'bad_verification_code' }, 422);
    await expect(exchangeGithubUserCode(CONFIG, { code: 'stale', fetchImpl })).rejects.toThrow(
      'GitHub refused the user authorization: bad_verification_code',
    );
  });
});

describe('userCanAccessGithubInstallation', () => {
  it('answers true only when GitHub lists the installation for the user', async () => {
    const fetchImpl = fetchJson({ installations: [{ id: 12345 }, { id: 67890 }] });
    await expect(
      userCanAccessGithubInstallation({
        userToken: 'user-token',
        installationId: '12345',
        fetchImpl,
      }),
    ).resolves.toBe(true);
    await expect(
      userCanAccessGithubInstallation({
        userToken: 'user-token',
        installationId: '99999',
        fetchImpl,
      }),
    ).resolves.toBe(false);
  });

  it('refuses to answer when GitHub rejects the listing', async () => {
    const fetchImpl = fetchJson({ message: 'Bad credentials' }, 401);
    await expect(
      userCanAccessGithubInstallation({
        userToken: 'user-token',
        installationId: '12345',
        fetchImpl,
      }),
    ).rejects.toThrow('GitHub refused the installation check (HTTP 401).');
  });
});
