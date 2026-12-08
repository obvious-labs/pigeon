/**
 * The dev-only test sign-in (decision 0010's checker mechanism): mints the
 * same single-use verification row the magic-link plugin's email would, then
 * sends the browser through the real verify endpoint, so the session, the
 * first-sign-in workspace creation, and every setup state are reachable
 * without an inbox.
 *
 * The gate lives in `testSignInDecision`, exported so its refusal is
 * unit-provable. It never exists on a deployed environment, so there is no
 * secret to leak — the 404 is the whole defense.
 */
import { randomBytes } from 'node:crypto';

import { insertMagicLinkVerification } from '@/data-access/setup';
import { getDb } from '@/db';
import { getEnv, type Env } from '@/env';
import { SIGN_IN_LINK_TTL_SECONDS } from '@/auth';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** 'allow' only off every deployed environment and only with the flag set. */
export function testSignInDecision(
  env: Pick<Env, 'appEnv' | 'allowTestSignIn'>,
): 'allow' | 'refuse' {
  return env.appEnv === 'sandbox' && env.allowTestSignIn ? 'allow' : 'refuse';
}

export async function GET(request: Request): Promise<Response> {
  if (testSignInDecision(getEnv()) === 'refuse') {
    return new Response('Not found', { status: 404 });
  }

  const url = new URL(request.url);
  const email = (url.searchParams.get('email') ?? '').trim();
  // Relative paths only: the redirect stays on this origin, and Better
  // Auth's own origin check re-validates the callback at verify time.
  const callbackURL = url.searchParams.get('callbackURL') ?? '/onboarding';
  if (!EMAIL_PATTERN.test(email) || !callbackURL.startsWith('/')) {
    return new Response(
      'Pass ?email=an address and an optional relative ?callbackURL, like ?email=ops@acme.example',
      { status: 400 },
    );
  }

  const token = randomBytes(24).toString('hex');
  const db = getDb();
  await insertMagicLinkVerification(db, {
    token,
    email,
    name: email.split('@')[0] ?? email,
    expiresAt: new Date(Date.now() + SIGN_IN_LINK_TTL_SECONDS * 1000),
  });

  const verify = new URL('/api/auth/magic-link/verify', url.origin);
  verify.searchParams.set('token', token);
  verify.searchParams.set('callbackURL', callbackURL);
  verify.searchParams.set('errorCallbackURL', '/sign-in');
  return Response.redirect(verify.toString(), 302);
}
