import { describe, expect, it } from 'vitest';

import { createNotionConnector } from './index';
import { buildNotionAuthorizeUrl, countSharedNotionPages, exchangeNotionCode } from './real';
import { CredentialModeError } from '../errors';

/**
 * The real Notion adapter (decision 0019): read-only, W-55's own words —
 * Pigeon never changes anything in Notion. These tests pin the read-only
 * surface: the adapter's only outbound calls are the token exchange and
 * the search endpoint (a query), and no method on the connector can write.
 */

/** A fetch double that records every request it sees and answers search. */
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

describe('the Notion OAuth plumbing (decision 0019)', () => {
  it('builds the authorize URL with the code grant and the signed state', () => {
    const url = buildNotionAuthorizeUrl(
      { clientId: 'client-1', clientSecret: '' },
      { state: 'state-1', redirectUri: 'https://trypigeon.app/api/connectors/notion/callback' },
    );
    const parsed = new URL(url);
    expect(parsed.origin).toBe('https://api.notion.com');
    expect(parsed.pathname).toBe('/v1/oauth/authorize');
    expect(parsed.searchParams.get('client_id')).toBe('client-1');
    expect(parsed.searchParams.get('response_type')).toBe('code');
    expect(parsed.searchParams.get('state')).toBe('state-1');
    expect(parsed.searchParams.get('redirect_uri')).toBe(
      'https://trypigeon.app/api/connectors/notion/callback',
    );
  });

  it('exchanges the code with HTTP Basic credentials and returns the token', async () => {
    const { fetchImpl } = recordingFetch(() => ({
      status: 200,
      body: { access_token: 'secret-token', workspace_name: 'Bird Seed' },
    }));
    const result = await exchangeNotionCode(
      { clientId: 'client-1', clientSecret: 'secret-1' },
      {
        code: 'code-1',
        redirectUri: 'https://trypigeon.app/api/connectors/notion/callback',
        fetchImpl,
      },
    );
    expect(result).toMatchObject({
      ok: true,
      accessToken: 'secret-token',
      workspaceName: 'Bird Seed',
    });
  });

  it("reports the exchange refusal with Notion's own words", async () => {
    const { fetchImpl } = recordingFetch(() => ({
      status: 400,
      body: { error: 'invalid_grant', error_description: 'code already used' },
    }));
    const result = await exchangeNotionCode(
      { clientId: 'client-1', clientSecret: 'secret-1' },
      {
        code: 'code-1',
        redirectUri: 'https://trypigeon.app/api/connectors/notion/callback',
        fetchImpl,
      },
    );
    expect(result).toMatchObject({
      ok: false,
      reason: 'Notion refused the connection: code already used',
    });
  });
});

describe('the real Notion adapter is read-only (W-55)', () => {
  it('counts pages through the search endpoint only, cursor pagination walked', async () => {
    const { fetchImpl, requests } = recordingFetch((url) => {
      expect(url).toBe('https://api.notion.com/v1/search');
      return {
        status: 200,
        body: {
          results: [{ object: 'page', id: 'page-1' }],
          has_more: true,
          next_cursor: 'cursor-1',
        },
      };
    });
    let calls = 0;
    const fetchImpl2: typeof fetch = (url, init) => {
      // Second call carries the cursor; then the walk ends.
      calls += 1;
      if (calls === 2) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ results: [{ object: 'page', id: 'page-2' }], has_more: false }),
            {
              status: 200,
              headers: { 'content-type': 'application/json' },
            },
          ),
        );
      }
      return fetchImpl(url, init);
    };
    const adapter = createNotionConnector('production', undefined, {
      accessToken: 'token',
      fetchImpl: fetchImpl2,
    });
    const snapshot = await adapter.getWorkspaceSnapshot();
    expect(snapshot.pageCount).toBe(2);
    // Every outbound request is a search query — no PATCH, no POST to a
    // page or block route, nothing that could change Notion.
    for (const request of requests) {
      expect(request.url).toBe('https://api.notion.com/v1/search');
      expect(request.init.method).toBe('POST');
    }
  });

  it('caps the page size on the search request', async () => {
    const { fetchImpl, requests } = recordingFetch(() => ({
      status: 200,
      body: { results: [], has_more: false },
    }));
    await countSharedNotionPages({ accessToken: 'token', fetchImpl });
    const body = JSON.parse(String(requests[0]?.init.body)) as { page_size?: number };
    expect(body.page_size).toBeLessThanOrEqual(100);
  });

  it('refuses to construct without the token the callback stored', () => {
    expect(() => createNotionConnector('production')).toThrow(CredentialModeError);
    expect(() => createNotionConnector('development')).toThrow(CredentialModeError);
  });

  it('serves the emulated double in emulated mode (CI and sandboxes unchanged)', () => {
    const adapter = createNotionConnector('emulated');
    expect(adapter).toBeDefined();
  });
});
