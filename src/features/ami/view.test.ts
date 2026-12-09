/**
 * Pins the Ami activity log's words (Q-5): the copy is the product, and the
 * W-53 walk found a raw Slack user id reaching the headline and context
 * lines — the guard turns it into the honest fallback label.
 */
import { describe, expect, it } from 'vitest';

import { activityChip, activityContext, activityHeadline } from './view';
import type { ActivityRow } from '@/data-access/ami';

function row(overrides: Partial<ActivityRow> = {}): ActivityRow {
  return {
    entry: {
      id: 'act-1',
      organizationId: 'org-1',
      action: 'sent',
      actorType: 'ami',
      detail: null,
      conversationId: 'cnv-1',
      createdAt: new Date('2026-12-08T10:42:00Z'),
    },
    actorName: null,
    subject: 'Invite a teammate',
    customerName: 'Nell Abara',
    pigeonholeName: 'Billing',
    ...overrides,
  } as ActivityRow;
}

describe('activityHeadline', () => {
  it('uses the entry detail when it has one', () => {
    expect(activityHeadline(row({ entry: { detail: 'Replied to Nell' } } as never))).toBe(
      'Replied to Nell',
    );
  });

  it('names the customer and subject', () => {
    expect(activityHeadline(row())).toBe('sent for Nell Abara: "Invite a teammate"');
  });

  it('never draws a raw Slack user id (W-53 walk finding)', () => {
    expect(activityHeadline(row({ customerName: 'U0123ABCD' }))).toBe(
      'sent for Slack user: "Invite a teammate"',
    );
  });
});

describe('activityContext', () => {
  it('joins the customer, pigeonhole and subject', () => {
    expect(activityContext(row())).toBe('Nell Abara · Billing · "Invite a teammate"');
  });

  it('guards a raw Slack user id in the context line', () => {
    expect(activityContext(row({ customerName: 'U-nellabara' }))).toBe(
      'Slack user · Billing · "Invite a teammate"',
    );
  });

  it('returns null when the row names nothing', () => {
    expect(
      activityContext(row({ subject: null, customerName: null, pigeonholeName: null })),
    ).toBeNull();
  });
});

describe('activityChip', () => {
  it('keeps the pinned words', () => {
    expect(activityChip('sent', 'ami')).toEqual({ words: 'Sent alone', tone: 'green' });
    expect(activityChip('drafted', 'ami')).toEqual({
      words: 'Waiting for approval',
      tone: 'violet',
    });
  });
});
