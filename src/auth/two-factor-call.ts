/**
 * Calling Better Auth's two-factor endpoints from server actions
 * (issue #330). The generated api methods for verify and disable take no
 * request-context argument, which would drop the cookies, so the calls go
 * through the handler. The browser's headers cannot be forwarded
 * wholesale: a Next server action's request carries a non-JSON
 * content-type, and the auth router accepts application/json only (it
 * refuses anything else with 415 before the endpoint runs — the F1
 * regression). The builder therefore forwards exactly what the auth
 * handler needs and sets the content-type itself.
 */
import type { getAuth } from './index';

type Auth = Awaited<ReturnType<typeof getAuth>>;

export interface TwoFactorCallResult {
  ok: boolean;
  /** The upstream response's code (INVALID_CODE, ...), null when absent. */
  errorCode: string | null;
  data: unknown;
}

/**
 * The request headers for a two-factor endpoint: the signed-in browser's
 * session cookie, its origin (the handler validates it against the
 * trusted origins; a referer is normalized to its bare origin), and the
 * JSON content-type the router requires.
 */
export function twoFactorEndpointHeaders(browserHeaders: Headers): Headers {
  const headers = new Headers();
  const cookie = browserHeaders.get('cookie');
  if (cookie) headers.set('cookie', cookie);
  const origin = browserHeaders.get('origin');
  const referer = browserHeaders.get('referer');
  if (origin) {
    headers.set('origin', origin);
  } else if (referer) {
    try {
      headers.set('origin', new URL(referer).origin);
    } catch {
      // An unparseable referer carries no origin; the endpoint's own
      // origin refusal then surfaces with its honest words.
    }
  }
  headers.set('content-type', 'application/json');
  return headers;
}

/**
 * POST one two-factor endpoint through the handler and unwrap its JSON
 * envelope. Non-2xx responses return `{ ok: false }` with the upstream
 * code; the caller owns the person-facing sentence and the log line.
 */
export async function postTwoFactorEndpoint(
  auth: Auth,
  browserHeaders: Headers,
  path: string,
  body: unknown,
): Promise<TwoFactorCallResult> {
  const response = await auth.handler(
    new Request(`${auth.options.baseURL}${path}`, {
      method: 'POST',
      headers: twoFactorEndpointHeaders(browserHeaders),
      body: JSON.stringify(body),
    }),
  );
  let data: unknown = null;
  let errorCode: string | null = null;
  try {
    const parsed = (await response.json()) as { code?: string } | null;
    if (!response.ok) {
      errorCode = parsed?.code ?? null;
    } else {
      data = parsed;
    }
  } catch {
    errorCode = null;
  }
  return { ok: response.ok, errorCode, data };
}
