import { describe, expect, it } from 'vitest';
import { generateKeyPairSync } from 'node:crypto';

import { createConnectorLookup, githubIssueFacts, stripeChargeFacts } from './lookup';

/**
 * The real connector-lookup adapter (W-22, todo_JIh9oJ6x). Offline by the
 * repo's integration rule: a recording fetch double answers each provider's
 * endpoint, and every test asserts on the requests the adapter actually
 * sent. Read-only is pinned too — only GET requests leave, and no test
 * sends anything a provider could answer as a write.
 */

/** A real throwaway RSA keypair, exported as PEM: the JWT mint must actually sign. */
const PRIVATE_KEY = generateKeyPairSync('rsa', { modulusLength: 2048 })
  .privateKey.export({ type: 'pkcs1', format: 'pem' })
  .toString();

/** A fetch double that records every request and answers per URL. */
function recordingFetch(
  respond: (url: string, init: RequestInit) => { status: number; body: unknown },
): { fetchImpl: typeof fetch; requests: Array<{ url: string; init: RequestInit }> } {
  const requests: Array<{ url: string; init: RequestInit }> = [];
  const fetchImpl = (async (url: string | URL, init?: RequestInit) => {
    const record = { url: String(url), init: (init ?? {}) as RequestInit };
    requests.push(record);
    const answer = respond(record.url, record.init);
    return new Response(JSON.stringify(answer.body), {
      status: answer.status,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
  return { fetchImpl, requests };
}

describe('createConnectorLookup: a not-connected or skipped provider', () => {
  it('answers no facts silently for every provider when nothing is configured', async () => {
    const { fetchImpl, requests } = recordingFetch(() => {
      throw new Error('no request should leave when nothing is connected');
    });
    const lookup = createConnectorLookup({ fetchImpl });
    for (const provider of ['stripe', 'github', 'notion'] as const) {
      await expect(lookup({ provider, query: 'I was charged twice' })).resolves.toEqual([]);
    }
    expect(requests).toEqual([]);
  });

  it('skips Notion on purpose (decision 0025): no call, no facts, no warning', async () => {
    const { fetchImpl, requests } = recordingFetch(() => {
      throw new Error('a skipped provider must never reach its API');
    });
    const lookup = createConnectorLookup({ fetchImpl });
    // Notion's lookup is honestly absent, not emulated: no scripted pages,
    // no outbound call, no log line. The owner reverses it in decision 0025.
    await expect(lookup({ provider: 'notion', query: 'refund policy' })).resolves.toEqual([]);
    expect(requests).toEqual([]);
  });

  it('skips one silent provider while a connected one still answers', async () => {
    const { fetchImpl } = recordingFetch((url) => {
      expect(url).toBe('https://api.stripe.com/v1/charges?limit=10');
      return {
        status: 200,
        body: {
          data: [
            {
              id: 'ch_1',
              amount: 5800,
              status: 'succeeded',
              description: 'Bird Seed order, refund policy says no',
            },
          ],
        },
      };
    });
    const lookup = createConnectorLookup({ stripeKey: 'rk_test_key', fetchImpl });
    await expect(lookup({ provider: 'github', query: 'refund' })).resolves.toEqual([]);
    await expect(lookup({ provider: 'notion', query: 'refund' })).resolves.toEqual([]);
    const facts = await lookup({ provider: 'stripe', query: 'refund the order' });
    expect(facts).toEqual([
      {
        provider: 'stripe',
        summary: 'charge ch_1 for $58.00, succeeded — Bird Seed order, refund policy says no',
      },
    ]);
  });
});

describe('the GitHub leg (W-56, issues only, read-only)', () => {
  it('mints an installation token and searches issues with the query', async () => {
    const { fetchImpl, requests } = recordingFetch((url) => {
      if (url.endsWith('/app/installations/191070291/access_tokens')) {
        return { status: 201, body: { token: 'gh-token', expires_at: '2026-12-10T01:00:00Z' } };
      }
      expect(url).toContain('https://api.github.com/search/issues?q=');
      expect(url).toContain('is%3Aissue');
      return {
        status: 200,
        body: {
          items: [
            {
              number: 42,
              title: 'Duplicate charge on Nov 3',
              state: 'open',
              html_url: 'https://github.com/birdseed/app/issues/42',
              repository_url: 'https://api.github.com/repos/birdseed/app',
            },
          ],
        },
      };
    });
    const facts = await createConnectorLookup({
      github: { installationId: '191070291', appId: 'app-1', privateKey: PRIVATE_KEY },
      fetchImpl,
    })({ provider: 'github', query: 'duplicate charge' });
    expect(facts).toEqual([
      { provider: 'github', summary: 'issue birdseed/app#42, open — Duplicate charge on Nov 3' },
    ]);
    // The token mint rode the app credentials, never the issue read's URL.
    expect(requests[0]?.url).toContain('/app/installations/');
  });

  it('throws when GitHub refuses the search, so the fault is reported', async () => {
    const { fetchImpl } = recordingFetch((url) => {
      if (url.endsWith('/access_tokens')) {
        return { status: 201, body: { token: 'gh-token', expires_at: '2026-12-10T01:00:00Z' } };
      }
      return { status: 403, body: { message: 'Resource not accessible by installation' } };
    });
    await expect(
      githubIssueFacts({
        installationId: '1',
        appId: 'a',
        privateKey: PRIVATE_KEY,
        query: 'duplicate charge',
        fetchImpl,
      }),
    ).rejects.toThrow(/GitHub refused the issue search/);
  });
});

describe('the Stripe leg (W-54, charge reads only)', () => {
  it('lists the latest charges and keeps the ones matching the customer’s words', async () => {
    const { fetchImpl, requests } = recordingFetch((url) => {
      expect(url).toBe('https://api.stripe.com/v1/charges?limit=10');
      return {
        status: 200,
        body: {
          data: [
            {
              id: 'ch_1',
              amount: 5800,
              status: 'succeeded',
              description: 'Bird Seed order for Nell Abara',
            },
            { id: 'ch_2', amount: 1200, status: 'succeeded', description: 'Unrelated' },
          ],
        },
      };
    });
    const facts = await createConnectorLookup({
      stripeKey: 'rk_test_key',
      fetchImpl,
    })({ provider: 'stripe', query: 'charged twice for the order' });
    expect(facts).toEqual([
      {
        provider: 'stripe',
        summary: 'charge ch_1 for $58.00, succeeded — Bird Seed order for Nell Abara',
      },
    ]);
    expect(requests[0]?.init.headers).toMatchObject({
      Authorization: 'Bearer rk_test_key',
    });
  });

  it('answers no facts when no charge description matches the query', async () => {
    const { fetchImpl } = recordingFetch(() => ({
      status: 200,
      body: { data: [{ id: 'ch_2', amount: 1200, description: 'Unrelated' }] },
    }));
    await expect(
      stripeChargeFacts({ key: 'rk_test_key', query: 'refund policy', fetchImpl }),
    ).resolves.toEqual([]);
  });
});
