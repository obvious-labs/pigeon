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
  GENERIC_EMPTY_QUEUE,
  HOLDING_REPLY_CONTEXT,
  NEEDS_A_HUMAN_QUEUE_SUB,
  NO_CONVERSATION_OPEN,
  promisedReplyChip,
  snoozedNotice,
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
});

describe('the done notice (#inbox-done-reopen)', () => {
  it("carries the prototype's words with the customer's full name", () => {
    expect(doneNotice('Agnes Bellweather')).toEqual({
      title: 'Marked done',
      words: 'It opens again in the inbox if Agnes Bellweather writes back.',
    });
  });
});

describe('promisedReplyChip (#inbox-done-reopen)', () => {
  it('promises a reply today while the holding reply stands and no one has answered', () => {
    expect(promisedReplyChip(new Date('2026-12-08T09:06:00Z'), false)).toBe(
      'Promised a reply today',
    );
  });

  it('goes quiet once a human has replied', () => {
    expect(promisedReplyChip(new Date('2026-12-07T09:06:00Z'), true)).toBeNull();
  });

  it('shows nothing when Ami never sent a holding reply', () => {
    expect(promisedReplyChip(null, false)).toBeNull();
  });
});

describe("the holding reply's thread label", () => {
  it("uses the prototype's muted words", () => {
    expect(HOLDING_REPLY_CONTEXT).toBe('sent a holding reply');
  });
});
