/**
 * The security log screen's view shaping (issue #331). Pure functions so
 * the tests pin the copy (Q-5) and the screen stays presentational. The
 * row's clock reads the viewer's zone (TZ-1's rule): the server page draws
 * it in the request header's zone, and the client leaf re-renders after
 * mount in the browser's own zone.
 */
import type { SecurityEventRow } from '@/core/security/data';
import { isSecurityEventAction, securityEventChipWords } from '@/core/security/events';

/** The chip words and tone one security event class draws. */
interface SecurityEventChip {
  words: string;
  tone: 'neutral' | 'violet' | 'green' | 'solid';
}

/** One rendered log row. */
export interface SecurityEventView {
  id: string;
  /** The row's raw instant (ISO), the client leaf's re-render source. */
  at: string;
  time: string;
  /** The stored human-readable detail line, drawn as written. */
  detail: string;
  /** The acting person's name, when the log can name one. */
  actorName: string | null;
  chip: SecurityEventChip;
}

/** One page of the log: the rows plus the cursor to the next older page. */
export interface SecurityEventPage {
  rows: SecurityEventView[];
  nextCursor: string | null;
}

/** The log's end line: the honest end, in Q-5's words. */
export const SECURITY_LOG_END_LINE = 'That is everything the log has recorded.';

/**
 * The row's clock: `10:42 AM`, read in the workspace viewer's zone.
 * Pure in `timeZone`, which is required — a clock that silently falls
 * back to a runtime zone is the #302 defect class.
 */
export function securityEventTime(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone,
  }).format(at);
}

/**
 * The log row the screen draws for one data row (page and action share
 * it). An action outside the closed set never renders: the log's writer
 * cannot mint one, and a hand-written row stays unread rather than
 * claiming words the vocabulary does not carry.
 */
export function toSecurityEventView(
  row: SecurityEventRow,
  timeZone: string,
): SecurityEventView | null {
  if (!isSecurityEventAction(row.event.action)) return null;
  return {
    id: row.event.id,
    at: new Date(row.event.createdAt).toISOString(),
    time: securityEventTime(new Date(row.event.createdAt), timeZone),
    detail: row.event.detail,
    actorName: row.actorName,
    chip: { words: securityEventChipWords(row.event.action), tone: 'neutral' },
  };
}
