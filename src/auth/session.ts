/**
 * Session helpers (decision 0003): the thin edge a server component or route
 * uses to read the session — one call here, never inline Better Auth calls in
 * pages. requireAuthSession redirects signed-out visitors to /sign-in (W-10's
 * signed-out half).
 */
import { cache } from 'react';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

import { getSessionCookie } from 'better-auth/cookies';

import { getAuth } from './index';

/**
 * The full session with its user, or null when nobody is signed in.
 * Wrapped in cache() (OD10-08): the layout and the page on one request
 * share the single read instead of paying Better Auth's session lookup
 * twice per navigation.
 */
const getAuthSession = cache(async function getAuthSession() {
  return getAuth().api.getSession({ headers: await headers() });
});

/** The session, or a redirect to /sign-in when there is none. */
export async function requireAuthSession() {
  const session = await getAuthSession();
  if (!session) {
    redirect('/sign-in');
  }
  return session;
}

/**
 * The session without a redirect, for the one public page that must know
 * whether its visitor is signed in (the /join invitation screen): null when
 * signed out, so the page renders its signed-out half itself.
 */
export async function readAuthSession() {
  return getAuthSession();
}

/**
 * Signed-in awareness for the public (site) group: cookie presence only, so a
 * site page can render "Open the inbox" instead of "Sign in" without touching
 * the database (P-2 keeps the public site up when the app is down). Site-side
 * consumption is coordinated through the lead agent; this is the tested helper
 * the pages will call.
 */
export function hasSessionHeaders(requestHeaders: Headers): boolean {
  return getSessionCookie(requestHeaders) !== null;
}
