/**
 * Shared view helpers for the tune-ami screens (T6): the words each
 * activity-log action draws and the time format the prototype shows.
 * Pure functions so the screens stay presentational and the tests pin
 * the copy (Q-5).
 */

import type { ActivityRow } from '@/data-access/ami';
import { displayCustomerName } from '@/core/conversations/format';

/** The chip words and tone one activity action draws (W-41's log). */
export interface ActivityChip {
  words: string;
  tone: 'neutral' | 'violet' | 'green' | 'solid';
}

export function activityChip(action: string, actorType: string): ActivityChip {
  if (action === 'drafted') return { words: 'Waiting for approval', tone: 'violet' };
  if (action === 'sent') {
    return actorType === 'ami'
      ? { words: 'Sent alone', tone: 'green' }
      : { words: 'Sent', tone: 'green' };
  }
  if (action === 'approved') return { words: 'Approved', tone: 'green' };
  if (action === 'handed_off') return { words: 'Handed off', tone: 'solid' };
  if (action === 'flock_matched') return { words: 'Added to a flock', tone: 'neutral' };
  if (action === 'refunded') return { words: 'Refunded', tone: 'green' };
  if (action === 'undone') return { words: 'Undone', tone: 'neutral' };
  if (action === 'moved') return { words: 'Moved', tone: 'neutral' };
  if (action === 'snoozed') return { words: 'Snoozed', tone: 'neutral' };
  if (action === 'done') return { words: 'Completed', tone: 'neutral' };
  if (action === 'reopened') return { words: 'Reopened', tone: 'neutral' };
  return { words: 'Sorted', tone: 'neutral' };
}

/**
 * The log line's headline: the entry's own detail when it has one, else
 * the action's plain words over the conversation it names.
 */
export function activityHeadline(row: {
  entry: ActivityRow['entry'];
  subject: string | null;
  customerName: string | null;
}): string {
  if (row.entry.detail) return row.entry.detail;
  // A legacy row stored under a raw Slack user id reads as the honest
  // label, never the bare id (W-53 walk finding).
  const who = row.customerName ? ` for ${displayCustomerName(row.customerName)}` : '';
  const what = row.subject ? `: "${row.subject}"` : '';
  return `${row.entry.action}${who}${what}`;
}

/** The log line's second line: the conversation the entry is about. */
export function activityContext(row: {
  subject: string | null;
  customerName: string | null;
  pigeonholeName: string | null;
}): string | null {
  const parts: string[] = [];
  if (row.customerName) parts.push(displayCustomerName(row.customerName));
  if (row.pigeonholeName) parts.push(row.pigeonholeName);
  if (row.subject) parts.push(`"${row.subject}"`);
  return parts.length === 0 ? null : parts.join(' · ');
}

/** The prototype's clock time: `10:42 AM`, on the UTC day the row carries. */
export function activityTime(at: Date): string {
  return `${at.getUTCHours() % 12 || 12}:${String(at.getUTCMinutes()).padStart(2, '0')} ${
    at.getUTCHours() < 12 ? 'AM' : 'PM'
  }`;
}

/** The stat's value words: `38`, `2 min`. */
export function firstReplyWords(minutes: number | null): string {
  if (minutes === null) return '—';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  return `${hours} hr`;
}
