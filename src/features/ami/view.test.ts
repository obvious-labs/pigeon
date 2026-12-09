/**
 * Pins the Ami activity log's words (Q-5): the copy is the product, and the
 * W-53 walk found a raw Slack user id reaching the headline and context
 * lines — the guard turns it into the honest fallback label.
 */
import { describe, expect, it } from 'vitest';

import { activityChip, activityContext, activityEvidence, activityHeadline } from './view';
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
    holeOwnerName: 'Wren Castellanos',
    draftRefundCents: null,
    ...overrides,
  } as ActivityRow;
}

describe('activityHeadline', () => {
  it('writes Ami answers verb-first over the subject (row 7)', () => {
    expect(activityHeadline(row())).toBe('Answered "Invite a teammate"');
  });

  it('writes a drafted row as the prototype does, refund included', () => {
    expect(
      activityHeadline(
        row({ entry: { action: 'drafted', actorType: 'ami' } as never, draftRefundCents: 5800 }),
      ),
    ).toBe('Drafted a refund reply for Nell Abara');
    expect(activityHeadline(row({ entry: { action: 'drafted', actorType: 'ami' } as never }))).toBe(
      'Drafted a reply for Nell Abara',
    );
  });

  it('writes a handoff as passing the conversation to a person', () => {
    expect(
      activityHeadline(
        row({
          entry: { action: 'handed_off', actorType: 'ami' } as never,
          subject: 'Contract question',
        }),
      ),
    ).toBe('Passed "Contract question" to a person');
  });

  it('writes a shooed sweep as the prototype does', () => {
    expect(
      activityHeadline(
        row({
          entry: { action: 'sent', actorType: 'ami' } as never,
          pigeonholeName: 'Shooed',
          subject: 'Partner with us for growth',
        }),
      ),
    ).toBe('Shooed "Partner with us for growth"');
  });

  it('never draws a raw Slack user id (W-53 walk finding)', () => {
    expect(activityHeadline(row({ customerName: 'U0123ABCD' }))).not.toContain('U0123ABCD');
  });

  it('names the person who acted on a person action (W-42)', () => {
    // A rule Wren added must say so: the headline reads the joined actor
    // name, not the anonymous verb alone.
    expect(
      activityHeadline(
        row({
          entry: { action: 'edited', actorType: 'user', actorUserId: 'usr-wren' } as never,
          actorName: 'Wren Castellanos',
          subject: 'House rules',
        }),
      ),
    ).toContain('by Wren');
  });
});

describe('activityEvidence', () => {
  it('draws the stored detail, with percent sure shortened (row 7)', () => {
    expect(
      activityEvidence(row({ entry: { detail: 'Sorted by Ami, 95 percent sure.' } as never })),
    ).toBe('Sorted by Ami, 95% sure.');
  });

  it('falls back to the shooed sweep line', () => {
    expect(
      activityEvidence(
        row({
          entry: { action: 'sent', actorType: 'ami', detail: null } as never,
          pigeonholeName: 'Shooed',
        }),
      ),
    ).toBe('None of them reached the inbox.');
  });

  it('returns null when the entry stores nothing', () => {
    expect(activityEvidence(row())).toBeNull();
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

  it('names the hole owner on a handoff (row 7)', () => {
    expect(activityChip('handed_off', 'ami', 'Wren Castellanos')).toEqual({
      words: 'Handed to Wren',
      tone: 'solid',
    });
    expect(activityChip('handed_off', 'ami', null)).toEqual({ words: 'Handed off', tone: 'solid' });
  });
});
