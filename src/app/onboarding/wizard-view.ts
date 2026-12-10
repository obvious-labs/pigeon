import type { AutonomyLevel, SetupStep } from '@/core/setup/service';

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
 *
 * A consent refusal (`?error=…` from the Gmail callback) suppresses the
 * release screen: the wrong-account refusal (2026-12-09) landed here on a
 * finished workspace and the "All set" screen swallowed the sentence naming
 * both addresses. A refused consent must always be readable, so the wizard
 * shows it on step 1 instead (the page pins the step for the same reason).
 */
export function isDoneScreen(input: {
  finished: boolean;
  replay: boolean;
  released: boolean;
  consentError?: string;
}): boolean {
  return input.finished && (!input.replay || input.released) && !input.consentError;
}

/**
 * The step the wizard renders (CK-2, 2026-12-09). A replay's ENTRY — the
 * account menu's own `?replay=1`, with no `?resumed=1` marker — always
 * renders step 1: the persisted step belongs to the first run, and resuming
 * it on a replay is what dropped a finished workspace straight onto
 * "Step 4 of 4: How long a leash?", one click away from rewriting the
 * pigeonholes' levels without a word of warning. The moves a replay makes
 * after it lands ride `?resumed=1` (the wizard keeps the replay on the
 * address) and render the step they saved, exactly like a first run's moves.
 * A consent refusal keeps the page's existing pin to step 1 whatever the
 * replay says.
 */
export function replayEntryStep(input: {
  replay: boolean;
  resumed: boolean;
  consentError?: string;
  savedStep: SetupStep;
}): SetupStep {
  if (input.consentError !== undefined) return 1;
  if (input.replay && !input.resumed) return 1;
  return input.savedStep;
}

/**
 * The "All set" screen's leash sentence (W-9, Q-5 copy honesty): it must
 * tell the truth about the levels actually chosen, never a fixed claim the
 * selections contradict. The prototype (first-run.html) draws "Every
 * pigeonhole starts on 'Draft only'" for its all-one-level scenario, so a
 * uniform selection keeps that shape; a mixed selection says so instead of
 * borrowing the "Every" claim from whichever hole happens to sort first.
 */
export function leashSentence(levels: AutonomyLevel[]): string {
  if (levels.length === 0) {
    return 'Every pigeonhole starts on “Draft only”';
  }
  const allSame = levels.every((level) => level === levels[0]);
  const first = levels[0];
  if (allSame && first !== undefined) {
    return `Every pigeonhole starts on “${LEVEL_LABELS[first]}”`;
  }
  const counts = new Map<AutonomyLevel, number>();
  for (const level of levels) {
    counts.set(level, (counts.get(level) ?? 0) + 1);
  }
  const parts = [...counts.entries()]
    // Lead with the most-chosen level, ties broken by the fixed level order,
    // so the sentence is stable regardless of how the holes sort.
    .sort((a, b) => b[1] - a[1] || AUTONOMY_ORDER.indexOf(a[0]) - AUTONOMY_ORDER.indexOf(b[0]))
    .map(([level, n]) => `${n} on “${LEVEL_LABELS[level]}”`);
  const head = parts.slice(0, -1).join(', ');
  const tail = parts[parts.length - 1] ?? '';
  return head
    ? `Pigeonholes start where you set them: ${head} and ${tail}`
    : `Pigeonholes start where you set them: ${tail}`;
}

/** The three leash levels, labeled exactly as the step-4 segmented rows do. */
const LEVEL_LABELS: Record<AutonomyLevel, string> = {
  draft_only: 'Draft only',
  ask_first: 'Ask first',
  send: 'Send',
};

/** The display order of the leash levels, matching LEASH_LEVELS in the wizard. */
const AUTONOMY_ORDER: AutonomyLevel[] = ['draft_only', 'ask_first', 'send'];
