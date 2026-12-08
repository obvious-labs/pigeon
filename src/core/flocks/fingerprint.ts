/**
 * The hunch fingerprint (K-3, K-5): a stable key for "the same problem",
 * derived from a message's words. Pure logic, unit-tested; the threshold
 * rule (at least 3 different customers) lives beside it.
 */

/** The words so common they never distinguish one problem from another. */
const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'any',
  'are',
  'as',
  'at',
  'be',
  'but',
  'by',
  'can',
  'do',
  'does',
  'for',
  'from',
  'i',
  'in',
  'is',
  "it's",
  'it',
  'its',
  'me',
  'my',
  'no',
  'not',
  'of',
  'on',
  'or',
  'our',
  'since',
  'so',
  'the',
  'their',
  'them',
  'there',
  'this',
  'to',
  'up',
  'us',
  'use',
  'was',
  'we',
  'when',
  'with',
  'you',
  'your',
]);

/**
 * The fingerprint of one message's words: the sorted, deduplicated content
 * words, joined. "Image paste is broken in the new editor" and "the new
 * editor ignores a pasted image" share the content words image, paste,
 * editor, new, so they fingerprint together (K-3's "describe the same
 * problem"). Numbers are kept: "#212" means something.
 */
export function fingerprintFromText(text: string): string {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 2 && !STOP_WORDS.has(word));
  return [...new Set(words)].sort().join(' ');
}

/**
 * Two fingerprints match when one's content words contain the other's
 * (a short "can't paste images" matches a longer report of the same
 * bug). Neither side may be empty.
 */
export function fingerprintsMatch(a: string, b: string): boolean {
  if (!a || !b) {
    return false;
  }
  const [small, large] = a.length <= b.length ? [a, b] : [b, a];
  const words = small.split(' ');
  const largeWords = new Set(large.split(' '));
  return words.every((word) => largeWords.has(word));
}

/** The hunch threshold (K-3): Ami raises a hunch only from this many. */
export const HUNCH_MIN_CUSTOMERS = 3;

/**
 * Whether the messages behind a fingerprint are enough for a hunch:
 * at least HUNCH_MIN_CUSTOMERS different customers (K-3 counts people,
 * not messages).
 */
export function isHunchWorthy(distinctCustomers: number): boolean {
  return distinctCustomers >= HUNCH_MIN_CUSTOMERS;
}
