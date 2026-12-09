/**
 * The per-pigeonhole autonomy levels (W-28) and the gates the answer and
 * send paths enforce on them. The words are the tune prototype's exact
 * pill labels (Q-5).
 */

export type AutonomyLevel = 'draft_only' | 'ask_first' | 'send' | 'never' | 'no_reply';

/** The tune prototype's exact pill words, level to label. */
export const AUTONOMY_WORDS: Record<AutonomyLevel, string> = {
  draft_only: 'Draft only',
  ask_first: 'Ask first',
  send: 'Send',
  never: 'Never Ami',
  no_reply: 'No reply',
};

export const DEFAULT_AUTONOMY: AutonomyLevel = 'draft_only';

/** Tolerates the schema default while refusing an unknown level loudly. */
export function parseAutonomyLevel(value: string): AutonomyLevel {
  if (value in AUTONOMY_WORDS) {
    return value as AutonomyLevel;
  }
  throw new Error(`unknown autonomy level "${value}"`);
}

/** The tune prototype's line under the autonomy heading: "Billing is set to Ask first". */
export function draftSettingLine(holeName: string, level: AutonomyLevel): string {
  return `${holeName} is set to ${AUTONOMY_WORDS[level]}`;
}

/** W-28: at these levels Ami drafts; Never Ami and No reply draft nothing. */
export function amiMayDraft(level: AutonomyLevel): boolean {
  return level === 'draft_only' || level === 'ask_first' || level === 'send';
}

/** W-28: at Send, Ami sends alone — no person taps anything first. */
export function amiSendsAlone(level: AutonomyLevel): boolean {
  return level === 'send';
}
