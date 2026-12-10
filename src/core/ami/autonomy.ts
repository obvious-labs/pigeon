/**
 * The per-pigeonhole autonomy levels (W-28) and the gates the answer and
 * send paths enforce on them. The words are the tune prototype's exact
 * pill labels (Q-5).
 */

export type AutonomyLevel = 'draft_only' | 'ask_first' | 'send' | 'never' | 'no_reply';

/** The tune prototype's exact pill words, level to label. */
const AUTONOMY_WORDS: Record<AutonomyLevel, string> = {
  draft_only: 'Draft only',
  ask_first: 'Ask first',
  send: 'Send',
  never: 'Never Ami',
  no_reply: 'No reply',
};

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

/**
 * The two reserved built-ins (W-8, W-48) by their stored slug: Needs a
 * human is Never Ami, Shooed is No reply. Reservedness is the hole's
 * identity — its slug — never its stored level: workspaces that signed up
 * before the server guard stored Draft only on these holes, and a level
 * read let them render and draft as ordinary holes (the Dec 10 production
 * finding on #247). A workspace cannot create a colliding slug — the name
 * check refuses any case or spacing of a taken name (W-47) — so the slug
 * is the reserved kind, whatever the row's autonomy column carries.
 */
const RESERVED_HOLES: Record<string, Extract<AutonomyLevel, 'never' | 'no_reply'>> = {
  'needs-a-human': 'never',
  shooed: 'no_reply',
};

/** The reserved behavior a slug carries, or null when the hole is not one of them. */
export function reservedAutonomyFor(nameKey: string): 'never' | 'no_reply' | null {
  return RESERVED_HOLES[nameKey] ?? null;
}

/** Whether this slug is one of the reserved built-ins, whatever its stored level says. */
export function isReservedHole(nameKey: string): boolean {
  return nameKey in RESERVED_HOLES;
}

/**
 * The autonomy that actually governs a hole: the reserved behavior its
 * slug carries, or — for an ordinary hole — its stored level. Every gate
 * the level decides (drafting, sending, the settings chips, the draft
 * header's words) reads the hole through this, so a legacy stored level
 * on a reserved hole can never act as one (the #247 production finding).
 */
export function effectiveAutonomy(nameKey: string, stored: string): AutonomyLevel {
  return RESERVED_HOLES[nameKey] ?? parseAutonomyLevel(stored);
}
