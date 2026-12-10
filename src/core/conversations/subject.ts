/**
 * The chat subject (the Dec 9 sweep, D-11/D-15): a chat conversation has no
 * visitor-typed subject, so the thread's first line stands in for one —
 * stored whole enough that the conversation screen's H1 can show it without
 * a mid-thought cut, while the list keeps its own truncation.
 */

/** The longest first line a chat stores as its subject (D-15: "up to about 120"). */
export const CHAT_SUBJECT_MAX = 120;

/**
 * The subject a chat conversation stores: the first message's first line,
 * whole up to CHAT_SUBJECT_MAX characters (an ellipsis marks the cut).
 * D-15's cut-at-60 subject is what made the row repeat itself (D-11) and
 * the H1 truncate mid-word; 120 keeps the row's own truncation doing the
 * cutting and lets the H1 wrap.
 */
export function chatSubjectFromText(text: string): string {
  const line = text.trim().split('\n')[0] ?? '';
  if (line.length <= CHAT_SUBJECT_MAX) {
    return line;
  }
  return `${line.slice(0, CHAT_SUBJECT_MAX - 1)}…`;
}
