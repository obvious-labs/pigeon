import { generateKeyPairSync } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { createGithubApiConnector, type GithubApiOptions } from './api';

/**
 * The real GitHub connector, offline: the transport is injected, so the
 * success and failure paths run against scripted GitHub responses.
 */

/** A real throwaway RSA keypair, exported as PEM: the JWT mint must actually sign. */
const PRIVATE_KEY = generateKeyPairSync('rsa', { modulusLength: 2048 })
  .privateKey.export({ type: 'pkcs1', format: 'pem' })
  .toString();
const APP_ID = '5894196';

function options(
  fetchImpl: typeof fetch,
  overrides: Partial<GithubApiOptions> = {},
): GithubApiOptions {
  return {
    installationId: '12345',
    appId: APP_ID,
    privateKey: PRIVATE_KEY,
    fetchImpl,
    ...overrides,
  };
}

/** A transport scripting one response per call, in order. */
function scriptedFetch(responses: Array<{ status: number; body: unknown }>): {
  fetch: typeof fetch;
  calls: Array<{ url: string; init?: RequestInit }>;
} {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  let index = 0;
  const doFetch: typeof fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    const next = responses[index] ?? { status: 500, body: {} };
    index += 1;
    return new Response(JSON.stringify(next.body), {
      status: next.status,
      headers: { 'content-type': 'application/json' },
    });
  };
  return { fetch: doFetch, calls };
}

describe('createGithubApiConnector', () => {
  it('reads an issue through the installation token (W-56)', async () => {
    const { fetch, calls } = scriptedFetch([
      { status: 201, body: { token: 'ghs_install', expires_at: '2026-12-09T04:00:00Z' } },
      {
        status: 200,
        body: {
          number: 212,
          title: 'Dark mode, please',
          state: 'open',
          html_url: 'https://github.com/birdseed/app/issues/212',
        },
      },
    ]);
    const connector = createGithubApiConnector(options(fetch));

    const result = await connector.getIssue('birdseed/app', 212);

    expect(result).toEqual({
      ok: true,
      issue: {
        repo: 'birdseed/app',
        number: 212,
        title: 'Dark mode, please',
        state: 'open',
        url: 'https://github.com/birdseed/app/issues/212',
      },
    });
    // Two calls: mint the token, then read the issue with it.
    expect(calls).toHaveLength(2);
    expect(calls[0]?.url).toBe('https://api.github.com/app/installations/12345/access_tokens');
    expect(calls[1]?.url).toBe('https://api.github.com/repos/birdseed/app/issues/212');
  });

  it('refuses a pull-request number asked as an issue', async () => {
    const { fetch } = scriptedFetch([
      { status: 201, body: { token: 'ghs_install', expires_at: '2026-12-09T04:00:00Z' } },
      {
        status: 200,
        body: {
          number: 219,
          title: 'A pull request',
          state: 'open',
          html_url: 'https://github.com/birdseed/app/pull/219',
          pull_request: { url: 'https://api.github.com/repos/birdseed/app/pulls/219' },
        },
      },
    ]);
    const connector = createGithubApiConnector(options(fetch));

    const result = await connector.getIssue('birdseed/app', 219);

    expect(result).toEqual({
      ok: false,
      reason: 'That number is a pull request, not an issue.',
    });
  });

  it('comments on an issue (the only write, W-56)', async () => {
    const { fetch, calls } = scriptedFetch([
      { status: 201, body: { token: 'ghs_install', expires_at: '2026-12-09T04:00:00Z' } },
      { status: 201, body: { id: 987 } },
    ]);
    const connector = createGithubApiConnector(options(fetch));

    const result = await connector.commentOnIssue('birdseed/app', 212, 'Shipped in v1.4.');

    expect(result).toEqual({ ok: true, commentId: '987' });
    expect(calls[1]?.init?.method).toBe('POST');
  });

  it('reads a pull request and reports a merged one as merged', async () => {
    const { fetch } = scriptedFetch([
      { status: 201, body: { token: 'ghs_install', expires_at: '2026-12-09T04:00:00Z' } },
      {
        status: 200,
        body: {
          number: 219,
          title: 'Add the dark theme toggle',
          state: 'closed',
          merged_at: '2026-12-09T03:00:00Z',
          html_url: 'https://github.com/birdseed/app/pull/219',
        },
      },
    ]);
    const connector = createGithubApiConnector(options(fetch));

    const pr = await connector.getPullRequest('birdseed/app', 219);

    expect(pr).toEqual({
      repo: 'birdseed/app',
      number: 219,
      title: 'Add the dark theme toggle',
      state: 'merged',
      url: 'https://github.com/birdseed/app/pull/219',
    });
  });

  it('returns null for a pull request that is not there', async () => {
    const { fetch } = scriptedFetch([
      { status: 201, body: { token: 'ghs_install', expires_at: '2026-12-09T04:00:00Z' } },
      { status: 404, body: { message: 'Not Found' } },
    ]);
    const connector = createGithubApiConnector(options(fetch));

    await expect(connector.getPullRequest('birdseed/app', 999)).resolves.toBeNull();
  });

  it('refuses the action when the token mint fails (the app lost the install)', async () => {
    const { fetch, calls } = scriptedFetch([{ status: 404, body: { message: 'Not Found' } }]);
    const connector = createGithubApiConnector(options(fetch));

    const result = await connector.getIssue('birdseed/app', 212);

    expect(result.ok).toBe(false);
    // No repo call ever left: an unusable token is a refusal, not a request.
    expect(calls).toHaveLength(1);
  });

  it('reports the GitHub error sentence when the issue read fails', async () => {
    const { fetch } = scriptedFetch([
      { status: 201, body: { token: 'ghs_install', expires_at: '2026-12-09T04:00:00Z' } },
      { status: 403, body: { message: 'Resource not accessible by integration' } },
    ]);
    const connector = createGithubApiConnector(options(fetch));

    const result = await connector.getIssue('birdseed/app', 212);

    expect(result).toEqual({
      ok: false,
      reason: 'Resource not accessible by integration',
      status: 403,
    });
  });

  it('tells a missing repository from a missing number with real probes (GH-1)', async () => {
    // GitHub answers 404 for the issue lookup; the adapter then asks about
    // the repository itself, and GitHub 404s that too. The REAL responses
    // decide: the repo is unreachable, whatever number was typed.
    const repoMissing = scriptedFetch([
      { status: 201, body: { token: 'ghs_1', expires_at: '2026-12-09T04:00:00Z' } },
      { status: 404, body: { message: 'Not Found' } },
      { status: 201, body: { token: 'ghs_2', expires_at: '2026-12-09T04:00:00Z' } },
      { status: 404, body: { message: 'Not Found' } },
    ]);
    const unreachable = await createGithubApiConnector(options(repoMissing.fetch)).getIssue(
      'birdseed/app',
      212,
    );
    expect(unreachable).toMatchObject({ ok: false, status: 404, repoUnreachable: true });
    // calls 1 and 3 are the per-call token mints; call 4 is the repo probe.
    expect(repoMissing.calls[3]?.url).toBe('https://api.github.com/repos/birdseed/app');

    // The repository resolves and only the number is wrong: no
    // repoUnreachable flag, so the service keeps the K-6 copy.
    const numberMissing = scriptedFetch([
      { status: 201, body: { token: 'ghs_1', expires_at: '2026-12-09T04:00:00Z' } },
      { status: 404, body: { message: 'Not Found' } },
      { status: 201, body: { token: 'ghs_2', expires_at: '2026-12-09T04:00:00Z' } },
      {
        status: 200,
        body: { id: 1, name: 'app', full_name: 'birdseed/app', private: false },
      },
    ]);
    const wrongNumber = await createGithubApiConnector(options(numberMissing.fetch)).getIssue(
      'birdseed/app',
      999,
    );
    expect(wrongNumber).toMatchObject({ ok: false, status: 404 });
    expect(wrongNumber).not.toHaveProperty('repoUnreachable', true);
  });

  it('mints a fresh installation token per call, never reusing one', async () => {
    const { fetch, calls } = scriptedFetch([
      { status: 201, body: { token: 'ghs_1', expires_at: '2026-12-09T04:00:00Z' } },
      { status: 200, body: { number: 1, title: 'a', state: 'open', html_url: 'u' } },
      { status: 201, body: { token: 'ghs_2', expires_at: '2026-12-09T04:10:00Z' } },
      { status: 200, body: { number: 2, title: 'b', state: 'open', html_url: 'u2' } },
    ]);
    const connector = createGithubApiConnector(options(fetch));

    await connector.getIssue('birdseed/app', 1);
    await connector.getIssue('birdseed/app', 2);

    expect(calls).toHaveLength(4);
    expect(calls[2]?.url).toBe('https://api.github.com/app/installations/12345/access_tokens');
  });

  it('never calls GitHub without a deadline behind the request', async () => {
    const { fetch, calls } = scriptedFetch([
      { status: 201, body: { token: 'ghs_install', expires_at: '2026-12-09T04:00:00Z' } },
      { status: 200, body: { number: 1, title: 'a', state: 'open', html_url: 'u' } },
    ]);
    const connector = createGithubApiConnector(options(fetch));

    await connector.getIssue('birdseed/app', 1);

    for (const call of calls) {
      expect(call.init?.signal).toBeDefined();
    }
  });
});
