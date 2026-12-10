import type { Metadata } from 'next';

import { SignInScreen } from './sign-in-screen';
import { safeNextPath } from '@/core/shared/safe-path';
import { getEnv } from '@/env';

export const metadata: Metadata = { title: 'Sign in' };

/**
 * /sign-in — the first-run prototype's sign-in screen, word for word (W-1).
 * A thin edge: the screen component owns the four prototype states (form,
 * sent, failed, expired — failed is woc_er1's honest send-failure state);
 * this page only accepts the ?intent=start and ?next params the site's
 * links carry.
 */
export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const nextParam = typeof params.next === 'string' ? params.next : undefined;
  // safeNextPath refuses the scheme-relative and backslash forms a bare
  // startsWith('/') lets through (S-5); the screen falls back to /inbox/all
  // on an undefined next.
  const safeNext = safeNextPath(nextParam);

  // DB-2: Google OAuth is optional. The env guard no longer refuses a boot
  // without its credentials; the screen hides the button instead. getEnv is
  // cached, so this reads the parsed environment once, not per request.
  const env = getEnv();
  const googleEnabled = Boolean(env.googleClientId && env.googleClientSecret);

  return <SignInScreen next={safeNext} googleEnabled={googleEnabled} />;
}
