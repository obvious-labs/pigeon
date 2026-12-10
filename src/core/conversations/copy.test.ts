/**
 * The prototype's exact words, asserted letter for letter (Q-5). The
 * quoted strings come from design/prototypes/answer.html's unpinned
 * states: #inbox-empty-queue, #inbox-snoozed, #inbox-done-reopen.
 */
import { describe, expect, it } from 'vitest';

import {
  doneNotice,
  EMPTY_QUEUE_TITLE,
  emptyQueueWords,
  FILTER_EMPTY_WORDS,
  FIRST_DAY_CHECKLIST,
  FIRST_DAY_TITLE,
  GENERIC_EMPTY_QUEUE,
  emptyHoleQueueWords,
  gmailFreshnessWords,
  firstDayMailto,
  HOLDING_LINE,
  HOLDING_REPLY_CONTEXT,
  NEEDS_A_HUMAN_QUEUE_SUB,
  NO_CONVERSATION_OPEN,
  promisedReplyChip,
  snoozedNotice,
  sortAttributionChip,
} from './copy';

const NOW = new Date('2026-12-08T12:00:00Z');

describe('the empty queue (#inbox-empty-queue)', () => {
  it('carries the prototype heading and sentence for Kind words', () => {
    expect(EMPTY_QUEUE_TITLE).toBe('Nothing needs you here');
    expect(emptyQueueWords('Kind words', 5)).toBe(
      'Ami answered all 5 in Kind words. New ones show up here when a person is needed.',
    );
  });

  it('keeps the generic words for the pairs the prototype does not draw', () => {
    expect(GENERIC_EMPTY_QUEUE).toEqual({
      title: 'Nothing here',
      words: 'No conversations match this filter yet.',
    });
  });

  it('names the hole for an empty pigeonhole queue on the All filter (Dec 10 retest)', () => {
    // No filter is applied there, so the filter words would be false.
    expect(emptyHoleQueueWords('Urgent')).toBe('No mail in Urgent yet.');
  });

  it("carries the empty detail pane's words", () => {
    expect(NO_CONVERSATION_OPEN).toEqual({
      title: 'No conversation open',
      words: 'Choose one from the list, or switch to All.',
    });
  });
});

describe('the Needs-a-human queue sub (#inbox-done-reopen)', () => {
  it('says why Ami stepped back', () => {
    expect(NEEDS_A_HUMAN_QUEUE_SUB).toBe('Ami stepped back from these, and says why.');
  });
});

describe('the snoozed notice (#inbox-snoozed)', () => {
  it("carries the prototype's words for Malin's snooze", () => {
    const notice = snoozedNotice(
      new Date('2026-12-09T09:00:00Z'),
      NOW,
      'Billing',
      'Malin Ostrander',
    );
    expect(notice.title).toBe('Snoozed until tomorrow, 9:00 AM');
    expect(notice.words).toBe('It comes back to Billing then, or sooner if Malin writes again.');
  });

  // CK-5: the notice must never quote the synthesized "Chat visitor …" row
  // name — the product's word for an unnamed visitor stands in.
  it("reads the product's word for a visitor with no real name", () => {
    const notice = snoozedNotice(new Date('2026-12-09T09:00:00Z'), NOW, 'How-to', null);
    expect(notice.words).toBe(
      'It comes back to How-to then, or sooner if the visitor writes again.',
    );
  });

  it('words the title in the viewer zone, not the server zone', () => {
    const now = new Date('2026-12-08T22:23:00Z'); // 5:23 PM EST
    const until = new Date('2026-12-09T01:23:00Z'); // 8:23 PM EST
    const notice = snoozedNotice(until, now, 'Billing', 'Malin Ostrander', 'America/New_York');
    expect(notice.title).toBe('Snoozed until today, 8:23 PM');
  });
});

describe('the done notice (#inbox-done-reopen)', () => {
  it("carries the prototype's words with the customer's full name", () => {
    expect(doneNotice('Agnes Bellweather')).toEqual({
      title: 'Marked done',
      words: 'It opens again in the inbox if Agnes Bellweather writes back.',
    });
  });

  it("uses the visitor's word when no real name exists (CK-5)", () => {
    expect(doneNotice(null)).toEqual({
      title: 'Marked done',
      words: 'It opens again in the inbox if the visitor writes back.',
    });
  });
});

describe('promisedReplyChip (#inbox-done-reopen)', () => {
  it('promises a follow-up while the holding reply stands and no one has answered', () => {
    expect(promisedReplyChip(new Date('2026-12-08T09:06:00Z'), false)).toBe(
      'Promised a follow-up',
    );
  });

  it('promises only what the holding line promised (HR-1): a follow-up, never a time', () => {
    expect(promisedReplyChip(new Date('2026-12-08T09:06:00Z'), false)).toMatch(
      /^Promised a follow-up$/,
    );
    expect(HOLDING_LINE).toContain('a person will follow up');
    expect(HOLDING_LINE).not.toMatch(/today|business day|hour|by \d/);
  });

  it('goes quiet once a human has replied', () => {
    expect(promisedReplyChip(new Date('2026-12-07T09:06:00Z'), true)).toBeNull();
  });

  it('shows nothing when Ami never sent a holding reply', () => {
    expect(promisedReplyChip(null, false)).toBeNull();
  });
});

describe("the header's sort-attribution chip (the Dec 10 retest)", () => {
  it('credits the person who moved it last, named like the activity log', () => {
    expect(sortAttributionChip(95, 'Imani Okafor')).toBe('Moved by Imani');
  });

  it("keeps Ami's sort words when no person moved it", () => {
    expect(sortAttributionChip(95, null)).toBe('Sorted by Ami, 95% sure');
  });

  it('shows no chip when there is no sort and no move', () => {
    expect(sortAttributionChip(null, null)).toBeNull();
  });
});

describe("the holding reply's thread label", () => {
  it("uses the prototype's muted words", () => {
    expect(HOLDING_REPLY_CONTEXT).toBe('sent a holding reply');
  });
});

describe('day one (woc_empty1, woc_empty2)', () => {
  it('titles the first-day inbox and lists the three ways mail arrives', () => {
    expect(FIRST_DAY_TITLE).toBe('Your inbox is ready');
    expect(FIRST_DAY_CHECKLIST.map((item) => item.words)).toEqual([
      'Add the chat widget',
      'Invite a teammate',
    ]);
    expect(FIRST_DAY_CHECKLIST.map((item) => item.href)).toEqual(['/connectors', '/team']);
  });

  it('builds the test-link mailto to the workspace address when Gmail is connected', () => {
    expect(firstDayMailto('support@birdworks.app')).toBe(
      'mailto:support@birdworks.app?subject=Hello%20Pigeon',
    );
  });

  it('builds the test-link mailto to Pigeon when no address exists yet', () => {
    expect(firstDayMailto(null)).toBe('mailto:hello@trypigeon.app?subject=Hello%20Pigeon');
  });

  it('reads the Gmail freshness in seconds while the sync is near', () => {
    const synced = new Date('2026-12-08T11:59:30Z');
    expect(gmailFreshnessWords(synced, NOW)).toBe('Gmail checked 30 seconds ago.');
  });

  it('falls back to minutes and then the quiet line as the wait grows', () => {
    expect(gmailFreshnessWords(new Date('2026-12-08T11:57:00Z'), NOW)).toBe(
      'Gmail checked 3 minutes ago.',
    );
    expect(gmailFreshnessWords(new Date('2026-12-08T09:00:00Z'), NOW)).toBe(
      'Gmail checked in a while ago.',
    );
  });

  it('gives each filter its one-sentence empty line', () => {
    expect(FILTER_EMPTY_WORDS.all).toContain('first message');
    expect(FILTER_EMPTY_WORDS.needs_you).toContain('Nothing is waiting on you');
    expect(FILTER_EMPTY_WORDS.ami_handled).toContain('Ami has handled');
    expect(FILTER_EMPTY_WORDS.snoozed).toContain('quiet hours end');
    expect(FILTER_EMPTY_WORDS.done).toContain('writes back');
  });
});
