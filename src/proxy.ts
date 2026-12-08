/**
 * The request guard (W-10's signed-out half): a signed-out visitor who hits
 * any signed-in app page lands on /sign-in instead. Cookie presence only —
 * the app pages themselves re-check the session server-side, so a stale or
 * forged cookie never reaches data. App routes are no-store so a back-button
 * visit after signing out re-requests the page and hits this guard (W-11).
 */
import { NextResponse, type NextRequest } from 'next/server';

import { getSessionCookie } from 'better-auth/cookies';

export function proxy(request: NextRequest) {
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
