/**
 * Pins the draft-grounding thread state (AMI-2, PR #285 retest): the draft
 * answers the customer's latest UNANSWERED message, so a question a person
 * already replied to later in the same thread stays answered. The holding
 * line never closes a question (W-3: Ami's voice, not an answer).
 */
import { describe, expect, it } from 'vitest';

import { latestOpenCustomerMessage, transcriptFromRows } from './thread';

type Row = {
  direction: 'incoming' | 'outgoing';
  body: string;
  sentByType: string | null;
  isHoldingReply?: boolean;
};

function incoming(body: string): Row {
  return { direction: 'incoming', body, sentByType: null };
}

function outgoing(body: string, sentByType: string, isHoldingReply = false): Row {
  return { direction: 'outgoing', body, sentByType, isHoldingReply };
}

describe('latestOpenCustomerMessage (AMI-2, PR #285 retest)', () => {
  it('with an answered earlier question, the open question is the newer one', () => {
    const rows = [
      incoming('Can I snooze a conversation?'),
      outgoing('You can snooze from the row menu.', 'user'),
      incoming('How do I rename a pigeonhole?'),
    ];
    expect(latestOpenCustomerMessage(rows)?.body).toBe('How do I rename a pigeonhole?');
  });

  it('every customer message answered means no open question', () => {
    const rows = [
      incoming('Can I snooze a conversation?'),
      outgoing('You can snooze from the row menu.', 'user'),
      incoming('And how do I rename a pigeonhole?'),
      outgoing('Hover the pigeonhole and choose Rename.', 'user'),
    ];
    expect(latestOpenCustomerMessage(rows)).toBeNull();
  });

  it('no replies at all means the latest incoming message is the open one', () => {
    const rows = [incoming('First question?'), incoming('Second question?')];
    expect(latestOpenCustomerMessage(rows)?.body).toBe('Second question?');
  });

  it('a holding reply never closes a question (W-3: it is not an answer)', () => {
    const rows = [
      incoming('Can I snooze a conversation?'),
      outgoing('A person will follow up.', 'ami', true),
    ];
    expect(latestOpenCustomerMessage(rows)?.body).toBe('Can I snooze a conversation?');
  });

  it('a question answered by the person before it stays answered when a newer one arrives', () => {
    const rows = [
      incoming('Snooze?'),
      outgoing('Snooze from the row menu.', 'user'),
      incoming('Rename?'),
      outgoing('Hover and choose Rename.', 'user'),
      incoming('One more: how do I add a teammate?'),
    ];
    expect(latestOpenCustomerMessage(rows)?.body).toBe('One more: how do I add a teammate?');
  });

  it('an empty thread has no open question', () => {
    expect(latestOpenCustomerMessage([])).toBeNull();
  });
});

describe('transcriptFromRows (A-4, W-7)', () => {
  it('labels every message by who wrote it, oldest first', () => {
    const rows: Row[] = [
      incoming('Hi, I was charged twice this month.'),
      outgoing('A person will follow up.', 'ami', true),
      outgoing('You can snooze from the row menu.', 'user'),
    ];
    const text = transcriptFromRows('Pricing question', rows);
    expect(text).toBe(
      'Pricing question\n\n' +
        'Customer: Hi, I was charged twice this month.\n\n' +
        'Ami: A person will follow up.\n\n' +
        'Support person: You can snooze from the row menu.',
    );
  });

  it('with no messages, the words are the subject alone', () => {
    expect(transcriptFromRows('Pricing question', [])).toBe('Pricing question');
  });
});
