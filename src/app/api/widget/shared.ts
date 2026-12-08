/**
 * Shared plumbing for the public widget routes (C-10): every request names
 * its workspace with the snippet's key and proves its origin with the
 * Referer header, which the browser sets and a host page cannot strip from
 * its own visitors. The visitor token stays in the widget page's sessionStorage.
 */
import { getDb } from '@/db';
import { getConnectorByWidgetKey } from '@/data-access/inbox';
import { NOT_SET_UP_COPY } from '@/core/conversations/visitor';

export interface WidgetAuth {
  organizationId: string;
}

/**
 * The key gate the API routes run: a fetch from the widget page is
 * same-origin, so its Referer is the widget page's, not the host site's.
 * The authoritative origin check ran when the /widget page rendered (an
 * iframe document request carries the host page's Referer); these calls
 * only need to prove the caller is a page holding a live connector key.
 */
export async function authorizeWidgetKey(
  request: Request,
): Promise<WidgetAuth | { error: Response }> {
  const key = new URL(request.url).searchParams.get('key') ?? undefined;
  const connectorRow = key ? await getConnectorByWidgetKey(getDb(), key) : undefined;
  if (!connectorRow || connectorRow.state !== 'connected') {
    return {
      error: Response.json(
        { reason: NOT_SET_UP_COPY },
        { status: 403, headers: NO_STORE },
      ),
    };
  }
  return { organizationId: connectorRow.organizationId };
}

export const NO_STORE = { 'cache-control': 'no-store' } as const;
