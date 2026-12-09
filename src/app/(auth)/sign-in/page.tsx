import { SignInScreen } from './sign-in-screen';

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
  const safeNext = nextParam && nextParam.startsWith('/') ? nextParam : undefined;

  return <SignInScreen next={safeNext} />;
}
