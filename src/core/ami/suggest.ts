/**
 * Ami's pigeonhole suggestion (W-47, the tune prototype's suggestion
 * banner): the words the banner draws and the one derivation it makes —
 * the teammate it names is the Feature request hole's owner, because the
 * suggestion files partnership pitches with them. CK-3: the message count
 * is real — the banner only shows when the workspace's own How-to rows
 * back it, and it says the real number, never the prototype's 11. Pure
 * functions only.
 */

import { isPartnershipPitch } from '@/core/shared/partnership';

export const SUGGESTION_NAME = 'Partnerships';
export const SUGGESTION_DESCRIPTION =
  'Partnership pitches, integrations, and ideas for working together.';

/** The banner's headline, as the prototype draws it. */
export function suggestionHeadline(name: string = SUGGESTION_NAME): string {
  return `Ami suggests a new pigeonhole: ${name}`;
}

/**
 * The banner's line (CK-3): the count is the workspace's real number of
 * How-to messages that read as pitches, and the teammate is the Feature
 * request owner's first name. With no owner to name, the sentence stays
 * whole — "better off with a person", never the truncated "with your.".
 */
export function suggestionLine(count: number, ownerFirstName: string | null): string {
  const who = ownerFirstName && ownerFirstName.trim() !== '' ? ownerFirstName : 'a person';
  const filed =
    count === 1
      ? '1 message filed under How-to this month was really a partnership pitch.'
      : `${count} messages filed under How-to this month were really partnership pitches.`;
  return `${filed} They'd be better off with ${who}.`;
}

export { isPartnershipPitch };

/** Whether the workspace still lacks the suggested hole. */
export function suggestionApplies(nameKeys: readonly string[]): boolean {
  const key = SUGGESTION_NAME.toLowerCase().replace(/[^a-z0-9]/g, '');
  return !nameKeys.some((existing) => existing.toLowerCase().replace(/[^a-z0-9]/g, '') === key);
}
