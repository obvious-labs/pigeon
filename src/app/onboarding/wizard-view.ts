/**
 * Which view the setup wizard renders (W-9): the four steps, or the "All
 * set" release screen. Extracted pure so the wizard's render and the tests
 * share one decision.
 *
 * A first-run workspace shows the release screen as soon as setup is
 * finished. A replay keeps the steps — including on a finished workspace,
 * which must still be able to walk the whole flow to the end (Q-8: no dead
 * ends) — and the release screen returns once "Release Ami" lands: the
 * action navigates to `/onboarding?released=1`, and `released` is what tells
 * the wizard the release just happened. A replay cannot infer it from
 * `finished`, which was already true when the replay began.
 */
export function isDoneScreen(input: {
  finished: boolean;
  replay: boolean;
  released: boolean;
}): boolean {
  return input.finished && (!input.replay || input.released);
}
