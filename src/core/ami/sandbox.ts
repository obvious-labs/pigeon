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

/** The prototype's example verdict for the first sample. */
export const SORT_INITIAL_VERDICT = {
  holeName: 'Billing',
  why: 'It mentions a charge and a card, and asks for money back.',
  next: 'Ami checks Stripe, drafts a reply, and asks Wren before sending.',
} as const;

/**
 * The verdict a live sort draws. The emulated model returns a hole and a
 * confidence but no rationale, so the why line states the sort and its
 * confidence ("95% sure", Q-5) and the next line is the hole's autonomy
 * guide — every word backed by the workspace's rows.
 */
export function liveVerdict(
  holeName: string,
  confidence: number,
  autonomy: string,
): {
  holeName: string;
  why: string;
  next: string;
} {
  return {
    holeName,
    why: `Sorted by Ami, ${confidence}% sure.`,
    next: isAutonomyLevel(autonomy) ? autonomyGuide(autonomy) : autonomyGuide('draft_only'),
  };
}
