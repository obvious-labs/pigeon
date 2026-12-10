/**
 * The inbox screens' visible words, drawn exactly from the answer
 * prototype's unpinned states (Q-5: copy exact). Composed here so the
 * server pages and the client screens render the same strings and the
 * tests can assert the prototype's words letter for letter.
 */
import { formatSnoozedUntil } from './format';
import { firstNameOf } from '@/core/shared/names';

/**
 * The reply-time promise the chat's holding line makes (W-3), worded once:
 * the thread's line and the queue's promised-reply chip repeat the same
 * words, so a visitor's chat and the team's row can never disagree
 * (retest defect 4: the chip said "today" while the chat said "one
 * business day").
 */
export const PERSON_REPLY_PROMISE = 'within one business day';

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
 * An empty pigeonhole queue's sentence on the All filter (the Dec 10
 * retest): with no filter applied there is no filter to fail to match, so
 * the generic filter words would be false. The sentence names the hole,
 * the way the sidebar's count words mark an empty one.
 */
export function emptyHoleQueueWords(holeName: string): string {
  return `No mail in ${holeName} yet.`;
}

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
 * Day one (woc_empty1): the words the queue shows before the workspace's
 * first conversation exists. The checklist names the three ways first mail
 * arrives, each a way to test it now; the Gmail line is the freshness the
 * connector card already shows, restated where the person is looking.
 */
export const FIRST_DAY_TITLE = 'Your inbox is ready';

/**
 * The checklist's mailto test link (woc_empty1): a draft to the workspace's
 * own support address, so the test message follows the same road the real
 * mail will. Before Gmail is connected there is no address to send to, so
 * the item stays honest and opens a draft to Pigeon's own hello line.
 */
export function firstDayMailto(supportAddress: string | null): string {
  const to = supportAddress ?? 'hello@trypigeon.app';
  return `mailto:${to}?subject=${encodeURIComponent('Hello Pigeon')}`;
}

/** The checklist's items: the words and where each action goes. */
export const FIRST_DAY_CHECKLIST = [
  {
    words: 'Add the chat widget',
    hint: 'Paste one snippet on your site and visitor messages arrive in the same inbox.',
    href: '/connectors',
    action: 'Open Connectors',
  },
  {
    words: 'Invite a teammate',
    hint: 'Support is a shared inbox. Bring the team in and answer together.',
    href: '/team',
    action: 'Open Team',
  },
] as const;

/**
 * The freshness line under the checklist while Gmail is connected
 * (woc_empty1): the same honesty the connector card's synced segment
 * keeps, restated where the person is looking while they wait for the
 * first message.
 */
export function gmailFreshnessWords(lastSyncedAt: Date, now: Date): string {
  const seconds = Math.max(0, Math.round((now.getTime() - lastSyncedAt.getTime()) / 1000));
  if (seconds < 60) {
    return `Gmail checked ${seconds} second${seconds === 1 ? '' : 's'} ago.`;
  }
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) {
    return `Gmail checked ${minutes} minute${minutes === 1 ? '' : 's'} ago.`;
  }
  return 'Gmail checked in a while ago.';
}

/** The one-sentence empty line per filter (woc_empty1). */
export const FILTER_EMPTY_WORDS: Record<
  'all' | 'needs_you' | 'ami_handled' | 'snoozed' | 'done',
  string
> = {
  all: 'When the first message lands, Ami sorts it and it shows up here.',
  needs_you: 'Nothing is waiting on you. Ami asks only when a message needs a person.',
  ami_handled: 'When Ami has handled something, it shows up here for you to see.',
  snoozed: 'Snoozed conversations come back here when their quiet hours end.',
  done: 'Conversations you mark done rest here, and reopen if the person writes back.',
} as const;

/**
 * The snoozed conversation's notice under the thread (#inbox-snoozed):
 * "Snoozed until tomorrow, 9:00 AM / It comes back to Billing then, or
 * sooner if Malin writes again." The note uses the customer's first name;
 * `customerName` null means a widget visitor with no real name, and the
 * product's word for one ("the visitor") stands in — never the synthesized
 * row label whose first word reads "Chat".
 */
export function snoozedNotice(
  until: Date,
  now: Date,
  holeName: string,
  customerName: string | null,
  timeZone = 'UTC',
): { title: string; words: string } {
  const who = visitorWordOrName(customerName);
  return {
    title: `Snoozed until ${formatSnoozedUntil(until, now, timeZone)}`,
    words: `It comes back to ${holeName} then, or sooner if ${who} writes again.`,
  };
}

/** The first name a notice uses; null reads as the product's word for an unnamed visitor. */
function visitorWordOrName(customerName: string | null): string {
  if (customerName === null) {
    return 'the visitor';
  }
  return customerName.split(' ')[0] ?? customerName;
}

/**
 * The done conversation's notice under the thread (#inbox-done-reopen):
 * "Marked done / It opens again in the inbox if Agnes Bellweather writes
 * back." — the note uses the customer's full name; null means an unnamed
 * widget visitor (see snoozedNotice).
 */
export function doneNotice(customerName: string | null): { title: string; words: string } {
  const who = customerName ?? 'the visitor';
  return {
    title: 'Marked done',
    words: `It opens again in the inbox if ${who} writes back.`,
  };
}

/**
 * The header's sort-attribution chip (the Dec 10 retest): when the newest
 * routing act is a person's move, the chip credits them by first name —
 * the activity log's naming — instead of leaving Ami's original sort
 * confidence standing as the last word. Ami's own sort keeps the
 * prototype's words; no sort and no move means no chip.
 */
export function sortAttributionChip(
  sortConfidence: number | null,
  movedByName: string | null,
): string | null {
  if (movedByName !== null) {
    return `Moved by ${firstNameOf(movedByName)}`;
  }
  return sortConfidence === null ? null : `Sorted by Ami, ${sortConfidence}% sure`;
}

/**
 * Ami's holding line when the hole's leash is not Send (W-28). The words
 * are the conversation prototype's, word for word — the build owner
 * reverted PR #205's "answer within one business day" to the prototype's
 * open-ended promise (Dec 10, PR #280). It lives here, next to
 * promisedReplyChip, so the header chip and the line the visitor saw can
 * never disagree again (HR-1): the chip promises only what this line
 * promised — a follow-up, never a time.
 */
export const HOLDING_LINE =
  'Hi, thanks for writing in. I’ve passed your message to the team, and a person will follow up.';

/**
 * The header chip while a promised reply still stands (W-35): a holding
 * reply went out and no human reply has followed. The promise does not
 * expire at midnight — the fixed seed walk can land on another day, and a
 * promise Ami made is still open until a person answers. The wording
 * tracks HOLDING_LINE above (HR-1): that line promises a follow-up, not a
 * reply today.
 */
export function promisedReplyChip(
  holdingReplySentAt: Date | null,
  humanReplied: boolean,
): string | null {
  if (holdingReplySentAt === null || humanReplied) {
    return null;
  }
  return 'Promised a follow-up';
}

/** The muted label on Ami's holding reply in the thread (#inbox-done-reopen). */
export const HOLDING_REPLY_CONTEXT = 'sent a holding reply';
