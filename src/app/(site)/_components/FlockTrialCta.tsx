'use client';

import {
  FLOCK_TRIAL_INTENT,
  SIGNUP_INTENT_COOKIE,
  SIGNUP_INTENT_MAX_AGE_SECONDS,
} from '@/core/billing/signup-intent';

/**
 * The pricing section's "Try Flock free for 14 days" (P-7): the visit
 * prototype's link, word for word, plus the mark that carries the trial
 * intent through sign-in. The cookie is first-party, holds no secret, and
 * lives 30 minutes; without JavaScript the link still reaches "Sign in to
 * Pigeon" exactly as drawn — only the intent does not come along.
 */
export function FlockTrialCta({ className, href }: { className: string; href: string }) {
  return (
    <a
      className={className}
      href={href}
      onClick={() => {
        document.cookie = `${SIGNUP_INTENT_COOKIE}=${FLOCK_TRIAL_INTENT}; max-age=${SIGNUP_INTENT_MAX_AGE_SECONDS}; path=/; samesite=lax`;
      }}
    >
      Try Flock free for 14 days
    </a>
  );
}
