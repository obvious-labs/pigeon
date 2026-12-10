/**
 * Every failure message's words, in one place (Q-5: copy is edited once;
 * woc_er7: one error wording pattern everywhere). The pattern, from the
 * design system's Content page (rev 11): say what happened (past tense,
 * no code, no blame), say what was lost or kept honestly, and offer the
 * one thing to do. Pure functions only; nothing here touches a provider.
 */

/** The retry affordance's label, everywhere the screen can offer it (W-31). */
export const TRY_AGAIN = 'Try again';

/**
 * The app error boundary (W-63's render half): a render or data error
 * stopped the screen. Nothing was changed, so the honest cost clause is
 * the keeping; the reset retries the segment.
 */
export const SCREEN_FAILED = {
  title: 'Something went wrong',
  words: 'The screen did not load. Nothing was changed.',
  action: TRY_AGAIN,
} as const;

/**
 * A refused reply send (W-31). The connector's real reason leads when it
 * gave one (W-39); the generic words are only the fallback. The draft is
 * kept either way, and the one action is Try again.
 */
export function notSentWords(reason: string | null): string {
  // The checker (woc_er7 defect 1) caught a raw adapter error reaching
  // the screen: a reason is the product's own words only when it carries
  // no internal ids. Anything else falls back to the designed sentence.
  const internalId = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
  const lead = reason && !internalId.test(reason) ? reason : 'Gmail did not accept the reply.';
  return `${lead} Your draft is still here. ${TRY_AGAIN}.`;
}

/**
 * A model outage is not a refusal (W-44's honesty note): the words say
 * what happened, that nothing was lost, and the one thing to do.
 */
export const MODEL_DOWN = {
  title: 'Ami isn’t responding right now',
  words: 'Ami’s model is not answering. Nothing was lost.',
  action: 'Try again in a moment',
} as const;

/**
 * Step 2's setup read failed (the /onboarding 504 fix, T7): the read runs
 * on demand and retries on the next mount, so the one thing to do is reload
 * the step. Nothing was stored, so nothing was lost.
 */
export const SETUP_READ_FAILED =
  'The read did not run. Nothing was stored. Reload this step to try again.';

/**
 * Step 2's read hit its budget: a timeout leaves the messages Ami already
 * sorted on the card (the honest tally), and the sentence says the read
 * stopped early. The retry is the same reload as the failure above.
 */
export function setupReadPartialWords(sorted: number, total: number): string {
  return `The read stopped early: ${sorted} of ${total} messages were sorted. The tallies below are the ones Ami finished. Reload this step to try again.`;
}

/**
 * Step 1's past-mail preview could not read the mailbox. The step can
 * still continue, so the words say what was kept and drop the ask (the
 * Continue button is already on the card).
 */
export const MAIL_PREVIEW_FAILED =
  'Your recent messages could not be read just now. Nothing was stored, and you can still continue.';

/**
 * A connector's callback did not complete (missing state or code, or the
 * exchange failed). Nothing was connected, and the card is where the one
 * action lives.
 */
export function connectIncompleteWords(provider: string): string {
  return `${provider} could not be connected just now. Nothing was connected. Try again from its card.`;
}

/**
 * A callback's signed state names a different workspace. "Try again" would
 * repeat the same mistake, so the one action names the fix: start the
 * connection from this workspace.
 */
export const CONNECT_WRONG_WORKSPACE =
  'That connection was started in a different workspace. Nothing was connected. Start the connection from this workspace.';

/**
 * The pigeonhole settings' try-the-sorting panel could not reach Ami. It
 * is a preview, so the honest cost is nothing: nothing was changed.
 */
export const SORT_TRY_FAILED =
  'Ami could not sort that just now. Nothing was changed. Try again in a moment.';

/**
 * A sign-in that ends while the composer is open (woc_er6): the send
 * fails, and the honest cost is nothing — the draft stays in the field.
 * The one action is carried by the Sign in again link beside the notice.
 */
export const SESSION_ENDED = {
  title: 'Your sign-in ended',
  words: 'Your sign-in ended, so the reply did not send. Your draft is still here.',
  action: 'Sign in again',
} as const;
