/**
 * The "Try the sorting" sandbox (W-48, the tune prototype's dark panel):
 * the sample messages, the initial example verdict, and the words a live
 * verdict draws. The three samples and the first sample's verdict are the
 * prototype's own copy (noted in BUILD-NOTES); a sort the visitor runs
 * draws the hole's real description as the why and its autonomy guide as
 * the next step, so every live word is backed by the workspace's rows.
 * Pure functions only.
 */

import { autonomyGuide, isAutonomyLevel } from './settings';

/** The prototype's three sample messages, in its order. */
export const SORT_SAMPLES = [
  'My card was charged twice this month.',
  'The export button does nothing in Safari.',
  'Do you integrate with Jira?',
] as const;

/**
 * The verdict a live sort draws (CK-12: the panel promises "and why", so
 * the why line leads with the sort's own reason — the words the model or
 * the scripted double reported — and keeps the confidence, per Q-5). A
 * hole whose destination is nobody draws a no-draft next line instead of
 * an autonomy guide that would promise a reply for a hole that sends to
 * no one (Shooed). Pure functions only.
 */
export function liveVerdict(
  holeName: string,
  confidence: number,
  autonomy: string,
  reason?: string | null,
  goesTo?: string | null,
): {
  holeName: string;
  why: string;
  next: string;
} {
  const reasonSentence = reason ? (reason.endsWith('.') ? reason : `${reason}.`) : null;
  return {
    holeName,
    why: reasonSentence
      ? `${reasonSentence} Sorted by Ami, ${confidence}% sure.`
      : `Sorted by Ami, ${confidence}% sure.`,
    next:
      goesTo === 'nobody'
        ? 'No reply is drafted — messages here reach no one.'
        : isAutonomyLevel(autonomy)
          ? autonomyGuide(autonomy)
          : autonomyGuide('draft_only'),
  };
}
