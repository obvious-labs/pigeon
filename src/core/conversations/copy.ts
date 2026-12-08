/**
 * The inbox screens' visible words, drawn exactly from the answer
 * prototype's unpinned states (Q-5: copy exact). Composed here so the
 * server pages and the client screens render the same strings and the
 * tests can assert the prototype's words letter for letter.
 */
import { formatSnoozedUntil } from './format';

/**
 * The queue's empty state for the hole-and-filter pairs the prototype does
 * not draw (#inbox-empty-queue draws only a pigeonhole on Needs you).
 */
export const GENERIC_EMPTY_QUEUE = {
  title: 'Nothing here',
  words: 'No conversations match this filter yet.',
} as const;

/** The empty pigeonhole queue's heading, from #inbox-empty-queue. */
export const EMPTY_QUEUE_TITLE = 'Nothing needs you here';

/**
 * The empty pigeonhole queue's sentence, from #inbox-empty-queue (Kind
 * words, 5 open): "Ami answered all 5 in Kind words. ..." The prototype
 * draws the sentence once, varying only the hole's name and open count.
 */
export function emptyQueueWords(holeName: string, openCount: number): string {
  return `Ami answered all ${openCount} in ${holeName}. New ones show up here when a person is needed.`;
}

/** The detail pane's empty state, also from #inbox-empty-queue. */
export const NO_CONVERSATION_OPEN = {
  title: 'No conversation open',
  words: 'Choose one from the list, or switch to All.',
} as const;

/** The Needs-a-human queue's line under its count, from #inbox-done-reopen. */
export const NEEDS_A_HUMAN_QUEUE_SUB = 'Ami stepped back from these, and says why.';

/**
 * The snoozed conversation's notice under the thread (#inbox-snoozed):
 * "Snoozed until tomorrow, 9:00 AM / It comes back to Billing then, or
 * sooner if Malin writes again." The note uses the customer's first name.
 */
export function snoozedNotice(
  until: Date,
  now: Date,
  holeName: string,
  customerName: string,
): { title: string; words: string } {
  const firstName = customerName.split(' ')[0] ?? customerName;
  return {
    title: `Snoozed until ${formatSnoozedUntil(until, now)}`,
    words: `It comes back to ${holeName} then, or sooner if ${firstName} writes again.`,
  };
}

/**
 * The done conversation's notice under the thread (#inbox-done-reopen):
 * "Marked done / It opens again in the inbox if Agnes Bellweather writes
 * back." — the note uses the customer's full name.
 */
export function doneNotice(customerName: string): { title: string; words: string } {
  return {
    title: 'Marked done',
    words: `It opens again in the inbox if ${customerName} writes back.`,
  };
}

/**
 * The header chip while Ami's holding reply stands (#inbox-done-reopen,
 * handoff.html): "Promised a reply today". The words say today, so the
 * chip shows while the holding reply was sent on the current UTC day
 * (the demo clock is UTC) and not after.
 */
export function promisedReplyChip(holdingReplySentAt: Date | null, now: Date): string | null {
  if (holdingReplySentAt === null) {
    return null;
  }
  const sent = holdingReplySentAt.toISOString().slice(0, 10);
  return sent === now.toISOString().slice(0, 10) ? 'Promised a reply today' : null;
}

/** The muted label on Ami's holding reply in the thread (#inbox-done-reopen). */
export const HOLDING_REPLY_CONTEXT = 'sent a holding reply';
