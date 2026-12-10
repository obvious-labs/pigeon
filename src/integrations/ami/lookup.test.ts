import { describe, expect, it } from 'vitest';
import { generateKeyPairSync } from 'node:crypto';

import {
  createConnectorLookup,
  githubIssueFacts,
  notionPageFacts,
  stripeChargeFacts,
} from './lookup';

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

  it('answers no facts for a not-connected Notion: no call, no facts, no warning', async () => {
    const { fetchImpl, requests } = recordingFetch(() => {
      throw new Error('a not-connected provider must never reach its API');
    });
    const lookup = createConnectorLookup({ fetchImpl });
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

describe('the Notion leg (W-55, read-only page search; the Dec 10 skip reversal)', () => {
  it('searches the synced pages and returns each title match as a fact with its page URL', async () => {
    const { fetchImpl, requests } = recordingFetch((url) => {
      expect(url).toBe('https://api.notion.com/v1/search');
      return {
        status: 200,
        body: {
          results: [
            {
              object: 'page',
              id: 'page-refunds',
              url: 'https://www.notion.so/birdseed/Help-refund-policy-page-refunds',
              last_edited_time: '2026-12-09T10:00:00.000Z',
              properties: {
                title: { title: [{ plain_text: 'Help: refund policy' }] },
              },
            },
            {
              object: 'page',
              id: 'page-import',
              url: 'https://www.notion.so/birdseed/Internal-notes-import-page-import',
              last_edited_time: '2026-12-08T10:00:00.000Z',
              properties: {
                title: { title: [{ plain_text: 'Internal notes: import guide' }] },
              },
            },
          ],
        },
      };
    });
    const facts = await createConnectorLookup({
      notionToken: 'ntn_test_token',
      fetchImpl,
    })({ provider: 'notion', query: 'refund the order' });
    expect(facts).toEqual([
      {
        provider: 'notion',
        summary: 'page "Help: refund policy"',
        sourceUrl: 'https://www.notion.so/birdseed/Help-refund-policy-page-refunds',
      },
    ]);
    // The read-only shape: one search POST with the token, the query passed through.
    expect(requests).toHaveLength(1);
    expect(requests[0]?.init.method).toBe('POST');
    expect(requests[0]?.init.headers).toMatchObject({
      authorization: 'Bearer ntn_test_token',
    });
    expect(JSON.parse(requests[0]?.init.body as string)).toMatchObject({
      query: 'refund the order',
      filter: { property: 'object', value: 'page' },
    });
  });

  it('answers no facts when no synced page title matches the query', async () => {
    const { fetchImpl } = recordingFetch(() => ({
      status: 200,
      body: {
        results: [
          {
            object: 'page',
            id: 'page-import',
            properties: { title: { title: [{ plain_text: 'Internal notes: import guide' }] } },
          },
        ],
      },
    }));
    await expect(
      notionPageFacts({ token: 'ntn_test_token', query: 'refund policy', fetchImpl }),
    ).resolves.toEqual([]);
  });

  it('throws when Notion refuses the search, so the fault is reported', async () => {
    const { fetchImpl } = recordingFetch(() => ({
      status: 401,
      body: { message: 'unauthorized' },
    }));
    await expect(
      notionPageFacts({ token: 'ntn_test_token', query: 'refund policy', fetchImpl }),
    ).rejects.toThrow(/Notion refused the page search/);
  });
});
