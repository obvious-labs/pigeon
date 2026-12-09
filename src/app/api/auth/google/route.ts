/**
 * GET /api/auth/google — starts the Google OAuth flow (W-4). The sign-in
 * screen renders "Continue with Google" as a plain anchor (the prototype's
 * shape); Better Auth's social sign-in is a POST, so this thin edge performs
 * it and hands back the authorize redirect. `next` carries a same-site
 * landing path; everything else goes to /inbox/all.
 */
import { NextResponse, type NextRequest } from 'next/server';

import { getAuth } from '@/auth';
import { safeNextPath } from '@/core/shared/safe-path';

export async function GET(request: NextRequest) {
  const next = request.nextUrl.searchParams.get('next');
  // safeNextPath refuses the scheme-relative and backslash forms a bare
  // startsWith('/') lets through (S-5).
  const callbackURL = safeNextPath(next);

  const result = await getAuth().api.signInSocial({
    body: { provider: 'google', callbackURL },
  });

  // With redirect enabled the endpoint returns the authorize URL; the token
  // variant only appears when redirects are disabled, which this app never
  // does.
  const authorizeUrl = result?.url;
  if (authorizeUrl === undefined) {
    // Back to the sign-in screen rather than a dead anchor — the screen's
    // copy is unchanged and the failure is logged server-side.
    return NextResponse.redirect(new URL('/sign-in', request.url));
  }

  return NextResponse.redirect(authorizeUrl);
}
