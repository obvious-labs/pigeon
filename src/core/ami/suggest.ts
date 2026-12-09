/**
 * Ami's pigeonhole suggestion (W-47, the tune prototype's suggestion
 * banner): the words the banner draws and the one derivation it makes —
 * the teammate it names is the Feature request hole's owner, because the
 * suggestion files partnership pitches with them. The message count is the
 * prototype's own copy, not a number the rows can support (no row records
 * why Ami filed a message where it did), so it is kept as copy and noted
 * in BUILD-NOTES. Pure functions only.
 */

export const SUGGESTION_NAME = 'Partnerships';
export const SUGGESTION_DESCRIPTION =
  'Partnership pitches, integrations, and ideas for working together.';

/** The banner's headline, as the prototype draws it. */
export function suggestionHeadline(name: string = SUGGESTION_NAME): string {
  return `Ami suggests a new pigeonhole: ${name}`;
}

/**
 * The banner's line. The count is the prototype's copy; the teammate is
 * the Feature request owner's first name, so the sentence stays true to
 * the workspace's own rows.
 */
export function suggestionLine(ownerFirstName: string): string {
  return `11 messages filed under How-to this month were really partnership pitches. They'd be better off with ${ownerFirstName}.`;
}

/** Whether the workspace still lacks the suggested hole. */
export function suggestionApplies(nameKeys: readonly string[]): boolean {
  const key = SUGGESTION_NAME.toLowerCase().replace(/[^a-z0-9]/g, '');
  return !nameKeys.some((existing) => existing.toLowerCase().replace(/[^a-z0-9]/g, '') === key);
}
