/**
 * The Flock-trial sign-up intent (P-7): the site's pricing CTA ("Try Flock
 * free for 14 days") marks the browser it was clicked from, the mark rides
 * the sign-in round trip in a first-party cookie, and the app shell reads
 * it when the sign-up lands. The trial's rules live in the billing domain
 * (`startTrial`); this module only carries and reads the mark, so it stays
 * free of server imports and is safe for the client CTA to import.
 *
 * The open-source launch removed the site's trial CTA (P-7), so nothing
 * writes the mark any more. The reader stays until track 9 moves billing to
 * the Hosted plan, which retires the Flock trial and this module with it.
 */

/** The first-party cookie that carries the intent through sign-in. */
export const SIGNUP_INTENT_COOKIE = 'pigeon_signup_intent';

/** The value the pricing CTA writes into the cookie. */
export const FLOCK_TRIAL_INTENT = 'flock-trial';

export type SignupIntent = 'flock_trial' | undefined;

/**
 * Reads the cookie's value on the server. Anything but the Flock intent —
 * absent, stale, or hand-edited — means "no intent", and a regular Start
 * free sign-up stays on Fledgling.
 */
export function parseSignupIntent(value: string | undefined): SignupIntent {
  return value === FLOCK_TRIAL_INTENT ? 'flock_trial' : undefined;
}
