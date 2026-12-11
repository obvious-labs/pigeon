import type { Metadata } from 'next';

import { TwoFactorChallengeScreen } from './two-factor-challenge-screen';

export const metadata: Metadata = { title: 'Two-step verification' };

/**
 * /sign-in/two-factor — the second-factor challenge (issue #330). The
 * enforcement hook redirects here after destroying the first-factor
 * session; the screen collects the authenticator code and hands it to
 * Better Auth's verify-totp endpoint. A thin edge: the screen component
 * owns the states, this page renders it.
 */
export default function TwoFactorChallengePage() {
  return <TwoFactorChallengeScreen />;
}
