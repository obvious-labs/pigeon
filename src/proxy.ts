/**
 * The request guard (W-10's signed-out half): a signed-out visitor who hits
 * any signed-in app page lands on /sign-in instead. Cookie presence only —
 * the app pages themselves re-check the session server-side, so a stale or
 * forged cookie never reaches data. App routes are no-store so a back-button
 * visit after signing out re-requests the page and hits this guard (W-11).
 *
 * CK-1/CK-13: the inbox addresses are canonical before the guard runs. A
 * legacy underscore spelling (/inbox/how_to, ?filter=needs_you) — sent in
 * email or Slack, bookmarked, or open in an old tab — 301s to the
 * hyphenated form instead of 404ing. A conversation id (a UUID, or any
 * created id) never carries an underscore, so replacing underscores in the
 * inbox path can only touch hole segments.
 */
import { NextResponse, type NextRequest } from 'next/server';

import { getSessionCookie } from 'better-auth/cookies';

/** The filter query params whose values changed spelling (CK-13). */
const LEGACY_FILTER_VALUES = new Map([
  ['needs_you', 'needs-you'],
  ['ami_handled', 'ami-handled'],
]);

/**
 * The canonical form of an /inbox address: hyphenated hole segments and a
 * hyphenated filter value. Returns the input untouched (changed: false)
 * when it already is canonical, so the proxy redirects only what it must.
 */
export function canonicalizeInboxAddress(
  pathname: string,
  searchParams: URLSearchParams,
): { pathname: string; search: string; changed: boolean } {
  let changed = false;
  const segments = pathname.split('/').map((segment) => {
    if (!segment.includes('_')) {
      return segment;
    }
    changed = true;
    return segment.replace(/_/g, '-');
  });
  const canonicalPathname = segments.join('/');

  const filter = searchParams.get('filter');
  if (filter !== null && LEGACY_FILTER_VALUES.has(filter)) {
    searchParams.set('filter', LEGACY_FILTER_VALUES.get(filter)!);
    changed = true;
  }
  const query = searchParams.toString();

  return { pathname: canonicalPathname, search: query === '' ? '' : `?${query}`, changed };
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === '/inbox' || pathname.startsWith('/inbox/')) {
    const searchParams = new URLSearchParams(request.nextUrl.searchParams);
    const canonical = canonicalizeInboxAddress(pathname, searchParams);
    if (canonical.changed) {
      const location = new URL(canonical.pathname, request.nextUrl);
      location.search = canonical.search;
      return NextResponse.redirect(location, 301);
    }
  }

  const sessionCookie = getSessionCookie(request);
  if (!sessionCookie) {
    const signIn = new URL('/sign-in', request.url);
    signIn.searchParams.set('next', request.nextUrl.pathname);
    return NextResponse.redirect(signIn);
  }

  const response = NextResponse.next();
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

export const config = {
  matcher: [
    '/ami/:path*',
    '/billing/:path*',
    '/connectors/:path*',
    '/feedback/:path*',
    '/flocks/:path*',
    '/inbox/:path*',
    '/pigeonhole-settings/:path*',
    '/settings/:path*',
    '/team/:path*',
  ],
};
