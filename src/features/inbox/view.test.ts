/**
 * The display mappers' prototype-exact words: the snoozed row's chip
 * (#inbox-snoozed) and Ami's holding reply label (#inbox-done-reopen).
 */
import { describe, expect, it } from 'vitest';

import type { ConversationDetail } from '@/core/conversations/detail';
import type { ConversationRow } from '@/core/conversations/rows';

import { toQueueRowView, toThreadMessageViews } from './view';

const NOW = new Date('2026-12-08T12:00:00Z');

const baseRow: ConversationRow = {
  id: 'cnv-1',
  pigeonholeId: 'hole-1',
  customerName: 'Malin Ostrander',
  at: new Date('2026-12-07T09:00:00Z'),
  subject: 'Pausing our plan for the summer',
  messageStart: 'We close the studio in July. Can we pause our plan for the month?',
  chip: 'Needs you',
  snoozedUntil: null,
};

describe('toQueueRowView with a snoozed row (#inbox-snoozed)', () => {
  it('keeps the message snippet and turns the chip into the snooze words', () => {
    const row = toQueueRowView(
      {
        ...baseRow,
        snoozedUntil: new Date('2026-12-09T09:00:00Z'),
        chip: 'Needs you',
      },
      { name: 'Billing', nameKey: 'billing' },
      NOW,
    );
    expect(row.chipLabel).toBe('Snoozed until tomorrow, 9:00 AM');
    expect(row.chipTone).toBe('neutral');
    expect(row.snippet).toBe('We close the studio in July. Can we pause our plan for the month?');
    expect(row.label).toBe(
      'Malin Ostrander in Billing. Pausing our plan for the summer. Snoozed until tomorrow, 9:00 AM. Yesterday.',
    );
  });

  it('leaves an unsnoozed row alone', () => {
    const row = toQueueRowView(baseRow, { name: 'Billing', nameKey: 'billing' }, NOW);
    expect(row.chipLabel).toBe('Needs you');
    expect(row.chipTone).toBe('solid');
  });
});

describe('toThreadMessageViews holding reply (#inbox-done-reopen)', () => {
  const detail = {
    customer: { name: 'Agnes Bellweather' },
    messages: [
      {
        id: 'msg-1',
        direction: 'outgoing',
        channel: 'gmail',
        body: 'Hi Agnes, I have passed this to Wren.',
        sentBy: 'Ami',
        createdAt: new Date('2026-12-08T09:06:00Z'),
        holdingReply: true,
      },
      {
        id: 'msg-2',
        direction: 'outgoing',
        channel: 'gmail',
        body: 'A later Ami message.',
        sentBy: 'Ami',
        createdAt: new Date('2026-12-08T10:00:00Z'),
        holdingReply: false,
      },
    ],
  } as unknown as ConversationDetail;

  it('labels the holding reply and leaves other Ami messages alone', () => {
    const views = toThreadMessageViews(detail);
    expect(views[0]?.context).toBe('sent a holding reply');
    expect(views[0]?.time).toBe('9:06 AM');
    expect(views[1]?.context).toBeUndefined();
  });
});
