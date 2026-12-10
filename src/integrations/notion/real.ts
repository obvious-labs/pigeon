/**
 * The real Notion connect plumbing (W-55, decision 0019): the connect flow
 * hands the browser to the Notion integration's OAuth authorization page and
 * the callback exchanges the code for a token. Read-only by construction —
 * the only Notion calls in this module are the token exchange and the
 * search endpoint; nothing here can create, update or delete anything.
 * fetch is injected so tests run offline.
 */
import { fetchWithDeadline } from '../deadline';
import type { NotionPage } from './types';

export interface NotionOAuthConfig {
  clientId: string;
  clientSecret: string;
}

const NOTION_API_BASE = 'https://api.notion.com/v1';
const NOTION_AUTHORIZE_BASE = 'https://api.notion.com/v1/oauth/authorize';
const NOTION_TIMEOUT_MS = 10_000;

/**
 * Notion's public API integration grant type: authorization_code. The
 * scopes are the integration's own configuration in the Notion console
 * (user-selected capabilities), so the authorize URL carries no scope
 * parameter — Notion shows the integration's configured capabilities on
 * the consent screen.
 */
export function buildNotionAuthorizeUrl(
  config: NotionOAuthConfig,
  options: { state: string; redirectUri: string },
): string {
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: options.redirectUri,
    response_type: 'code',
    owner: 'user',
    state: options.state,
  });
  return `${NOTION_AUTHORIZE_BASE}?${params.toString()}`;
}

interface NotionTokenResponse {
  access_token?: string;
  workspace_name?: string;
  error?: string;
  error_description?: string;
}

/** The OAuth exchange for a code from the callback: one call, no SDK. */
export async function exchangeNotionCode(
  config: NotionOAuthConfig,
  options: { code: string; redirectUri: string; fetchImpl?: typeof fetch },
): Promise<
  { ok: true; accessToken: string; workspaceName: string | null } | { ok: false; reason: string }
> {
  const response = await fetchWithDeadline(
    options.fetchImpl ?? fetch,
    `${NOTION_API_BASE}/oauth/token`,
    {
      method: 'POST',
      headers: {
        // Notion's token endpoint takes the client credentials as HTTP
        // Basic auth (RFC 6749 client_secret_basic), not in the body.
        authorization: `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64')}`,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        code: options.code,
        redirect_uri: options.redirectUri,
      }),
    },
    NOTION_TIMEOUT_MS,
    () => new Error('The Notion authorization exchange did not settle.'),
  );
  const data = (await response.json().catch(() => undefined)) as NotionTokenResponse | undefined;
  if (!response.ok || !data?.access_token) {
    return {
      ok: false,
      reason:
        data?.error_description || data?.error
          ? `Notion refused the connection: ${data.error_description ?? data.error}`
          : 'Notion refused the connection.',
    };
  }
  return { ok: true, accessToken: data.access_token, workspaceName: data.workspace_name ?? null };
}

interface NotionSearchResponse {
  results?: Array<{ object?: string; id?: string }>;
  has_more?: boolean;
  next_cursor?: string | null;
}

/**
 * Counts the pages shared with the integration, walking the search
 * endpoint's cursor pagination with the page size capped. Search returns
 * pages and databases; only pages count toward the card's figure. This is
 * the adapter's entire read surface: a search query, nothing written.
 */
export async function countSharedNotionPages(options: {
  accessToken: string;
  fetchImpl?: typeof fetch;
  /** Test seam: pin the page size (Notion caps it at 100). */
  pageSize?: number;
}): Promise<{ pageCount: number; truncated: boolean }> {
  const pageSize = options.pageSize ?? 100;
  let pageCount = 0;
  let cursor: string | null = null;
  let truncated = false;
  // The walk is bounded: a workspace sharing more pages than this cap
  // reports the cap with `truncated`, so the card never loops forever on
  // a hostile or enormous workspace.
  const maxPages = 10_000;
  do {
    const response = await fetchWithDeadline(
      options.fetchImpl ?? fetch,
      `${NOTION_API_BASE}/search`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${options.accessToken}`,
          'content-type': 'application/json',
          'notion-version': '2022-06-28',
        },
        body: JSON.stringify({
          filter: { property: 'object', value: 'page' },
          page_size: pageSize,
          ...(cursor ? { start_cursor: cursor } : {}),
        }),
      },
      NOTION_TIMEOUT_MS,
      () => new Error('The Notion page count did not settle.'),
    );
    if (!response.ok) {
      throw new Error(`Notion refused the page count (HTTP ${response.status}).`);
    }
    const data = (await response.json().catch(() => undefined)) as NotionSearchResponse | undefined;
    const results = data?.results ?? [];
    pageCount += results.length;
    if (pageCount >= maxPages) {
      truncated = true;
      break;
    }
    cursor = data?.has_more ? (data.next_cursor ?? null) : null;
  } while (cursor);
  return { pageCount, truncated };
}

interface NotionSearchPageResponse {
  results?: Array<{
    object?: string;
    id?: string;
    url?: string;
    last_edited_time?: string;
    properties?: { title?: { title?: Array<{ plain_text?: string }> } };
  }>;
  has_more?: boolean;
  next_cursor?: string | null;
}

/**
 * One search walk for the adapter's searchPages: query passed through,
 * page size capped, cursor pagination followed, result count bounded.
 * Read-only like the count above — a search query, nothing written.
 */
export async function searchNotionPages(options: {
  accessToken: string;
  query: string;
  fetchImpl?: typeof fetch;
}): Promise<NotionPage[]> {
  const pages: NotionPage[] = [];
  let cursor: string | null = null;
  const maxPages = 100;
  do {
    const response = await fetchWithDeadline(
      options.fetchImpl ?? fetch,
      `${NOTION_API_BASE}/search`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${options.accessToken}`,
          'content-type': 'application/json',
          'notion-version': '2022-06-28',
        },
        body: JSON.stringify({
          query: options.query,
          filter: { property: 'object', value: 'page' },
          page_size: 100,
          ...(cursor ? { start_cursor: cursor } : {}),
        }),
      },
      NOTION_TIMEOUT_MS,
      () => new Error('The Notion page search did not settle.'),
    );
    if (!response.ok) {
      throw new Error(`Notion refused the page search (HTTP ${response.status}).`);
    }
    const data = (await response.json().catch(() => undefined)) as
      NotionSearchPageResponse | undefined;
    for (const result of data?.results ?? []) {
      if (!result.id) continue;
      const title =
        result.properties?.title?.title?.map((part) => part.plain_text ?? '').join('') ?? '';
      pages.push({
        pageId: result.id,
        title,
        ...(result.url ? { url: result.url } : {}),
        lastSyncedAt: result.last_edited_time ?? new Date().toISOString(),
      });
      if (pages.length >= maxPages) return pages;
    }
    cursor = data?.has_more ? (data.next_cursor ?? null) : null;
  } while (cursor);
  return pages;
}
