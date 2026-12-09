/**
 * Shared plumbing for the public widget routes (C-10): every request names
 * its workspace with the snippet's key and proves its origin with the
 * Referer header, which the browser sets and a host page cannot strip from
 * its own visitors. The visitor token stays in the widget page's sessionStorage.
 */
import { z } from 'zod';

import { getDb } from '@/db';
import { getConnectorByWidgetKey } from '@/core/inbox/data';
import { NOT_SET_UP_COPY } from '@/core/conversations/visitor';

export interface WidgetAuth {
  organizationId: string;
}

/**
 * The shared body parser (OD4-09): the four widget routes read their POST
 * bodies through one Zod schema each, defined beside the gate they share.
 * A malformed body — wrong JSON, a missing or non-string field — is
 * rejected with the routes' own 400 before any domain call runs.
 */

/** The visitor's thread token, present in every widget body. */
const visitorToken = z.string().min(1);

const messagesBody = z.object({
  visitorToken,
  // The route has always capped a message at 2000 characters (the widget
  // textarea has no maxLength); keep the truncation, not a new refusal.
  text: z
    .string()
    .trim()
    .min(1)
    .transform((text) => text.slice(0, 2000)),
});
// The empty-state handoff (C-8) has no conversation yet: the visitor chose
// "Talk to a person" before writing anything, and the thread opens in
// Needs a human. Fallback keeps its own schema — its route needs an
// existing conversation to fall back from.
const handoffBody = z.object({ visitorToken, conversationId: z.string().min(1).optional() });
const fallbackBody = z.object({ visitorToken, conversationId: z.string().min(1) });
const emailBody = z.object({
  visitorToken,
  conversationId: z.string().min(1),
  // Same deliberately plain rule the consent screen runs (core/shared/text).
  email: z
    .string()
    .trim()
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/),
});

/** One parsed widget body, narrowed to the words the route's domain call takes. */
export type WidgetBody =
  | { kind: 'messages'; visitorToken: string; text: string }
  | { kind: 'handoff'; visitorToken: string; conversationId?: string }
  | { kind: 'fallback'; visitorToken: string; conversationId: string }
  | { kind: 'email'; visitorToken: string; conversationId: string; email: string };

/**
 * Parse a widget POST body (the messages schema without the conversation id:
 * a handoff before the first message has none). Returns the parsed body or
 * null, which the route answers with its 400.
 */
export function parseWidgetBody(
  kind: 'messages' | 'handoff' | 'fallback' | 'email',
  body: unknown,
): WidgetBody | null {
  const parsed = (() => {
    switch (kind) {
      case 'messages':
        return messagesBody.safeParse(body);
      case 'handoff':
        return handoffBody.safeParse(body);
      case 'fallback':
        return fallbackBody.safeParse(body);
      case 'email':
        return emailBody.safeParse(body);
    }
  })();
  if (!parsed.success) return null;
  return { kind, ...parsed.data } as WidgetBody;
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
      error: Response.json({ reason: NOT_SET_UP_COPY }, { status: 403, headers: NO_STORE }),
    };
  }
  return { organizationId: connectorRow.organizationId };
}

export const NO_STORE = { 'cache-control': 'no-store' } as const;
