/**
 * Pins the Ami activity log's words (Q-5): the copy is the product, and the
 * W-53 walk found a raw Slack user id reaching the headline and context
 * lines — the guard turns it into the honest fallback label.
 */
import { describe, expect, it } from 'vitest';

import {
  activityChip,
  activityContext,
  activityEvidence,
  activityHeadline,
  onDutyLine,
  settingsEditHeadline,
  showRuleAddedNote,
  splitActivityRows,
  toActivityView,
} from './view';
import type { ActivityRow } from '@/core/ami/data';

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
    assigneeName: null,
    draftApprovedByName: null,
    ...overrides,
  } as ActivityRow;
}

/**
 * TZ-1: the log's clock and the header's on-duty line answer to the
 * workspace's zone. The retest case: 04:19 UTC at 11:19 PM Eastern read
 * "4:19 AM" on the log, and the header claimed a hardcoded "6:00 AM this
 * morning".
 */
describe('toActivityView in the workspace zone (TZ-1)', () => {
  it('an evening in America: 04:19 UTC reads 11:19 PM Eastern', () => {
    const view = toActivityView(
      row({ entry: { createdAt: new Date('2026-12-10T04:19:00Z') } as never }),
      'America/New_York',
    );
    expect(view.time).toBe('11:19 PM');
  });

  it('defaults to the runtime zone, the #238 flocks pattern', () => {
    const view = toActivityView(
      row({ entry: { createdAt: new Date('2026-12-08T10:42:00Z') } as never }),
      'UTC',
    );
    expect(view.time).toBe('10:42 AM');
  });
});

describe('onDutyLine (TZ-1)', () => {
  const zone = 'America/New_York';

  it('keeps the prototype shape on a same-zone morning', () => {
    expect(
      onDutyLine(new Date('2026-12-10T14:00:00Z'), new Date('2026-12-10T15:30:00Z'), zone),
    ).toBe('Your agent. On duty since 9:00 AM this morning, and not complaining.');
  });

  it('says "today" when the release was this zone afternoon', () => {
    expect(
      onDutyLine(new Date('2026-12-10T18:00:00Z'), new Date('2026-12-10T22:00:00Z'), zone),
    ).toBe('Your agent. On duty since 1:00 PM today, and not complaining.');
  });

  it('says "yesterday" by the zone calendar, not the UTC one', () => {
    expect(
      onDutyLine(new Date('2026-12-10T03:00:00Z'), new Date('2026-12-10T15:30:00Z'), zone),
    ).toBe('Your agent. On duty since 10:00 PM yesterday, and not complaining.');
  });

  it('names the date when the release was an older day (the seed case)', () => {
    expect(
      onDutyLine(new Date('2026-11-20T09:00:00Z'), new Date('2026-12-10T15:30:00Z'), zone),
    ).toBe('Your agent. On duty since 4:00 AM on Nov 20, and not complaining.');
  });
});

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

  it('humanizes the looped-in row — never the raw verb (the Dec 10 dogfood walk, defect 4b)', () => {
    // The walk found the team log rendering "looped_in by Wren": the
    // headline's default fell through to the raw action verb. The row says
    // what happened, in the log's own verb-first pattern, with the actor
    // attribution the person rows carry.
    expect(
      activityHeadline(
        row({
          entry: { action: 'looped_in', actorType: 'user', actorUserId: 'usr-wren' } as never,
          actorName: 'Wren Castellanos',
          subject: 'Changing our renewal terms',
        }),
      ),
    ).toBe('Looped in "Changing our renewal terms" by Wren');
  });

  it('names the assignee, never the customer, on an assigned row (T6 re-walk)', () => {
    // The re-walk reproduced the line reading "Assigned … to Slack user":
    // the customer's name — a raw Slack id on the walked build — stood
    // where the assignee belongs. The conversation screen simultaneously
    // showed the true assignee ("Assigned to Marisol").
    expect(
      activityHeadline(
        row({
          entry: { action: 'assigned', actorType: 'user', actorUserId: 'usr-wren' } as never,
          actorName: 'Wren Castellanos',
          subject: 'Does the Flock plan include a shared team inbox for three people?',
          customerName: 'U-nellabara',
          assigneeName: 'Marisol Achterberg',
        }),
      ),
    ).toBe(
      'Assigned "Does the Flock plan include a shared team inbox for three people?" to Marisol by Wren',
    );
  });

  it('keeps the honest fallback when an assigned row has no assignee', () => {
    expect(
      activityHeadline(row({ entry: { action: 'assigned', actorType: 'user' } as never })),
    ).toBe('Assigned "Invite a teammate" to a teammate');
  });

  it('headlines a pigeonhole edit with what was edited, from the stored detail (T6 re-walk)', () => {
    // The re-walk: a pigeonhole edit was headlined "Edited a reply" while
    // its evidence read "Pigeonhole Billing edited. Ami sorts new messages
    // by the new description." A workspace edit has no conversation, so
    // the detail's own words headline the row (Q-10).
    expect(
      activityHeadline(
        row({
          entry: {
            action: 'edited',
            actorType: 'user',
            actorUserId: 'usr-wren',
            detail: 'Pigeonhole Billing edited. Ami sorts new messages by the new description.',
          } as never,
          actorName: 'Wren Castellanos',
          subject: null,
          customerName: null,
          pigeonholeName: null,
        }),
      ),
    ).toBe('Pigeonhole Billing edited by Wren');
  });

  it('headlines an autonomy change with its own words too', () => {
    expect(
      activityHeadline(
        row({
          entry: {
            action: 'edited',
            actorType: 'user',
            actorUserId: 'usr-wren',
            detail: 'Autonomy for Billing set to Send.',
          } as never,
          actorName: 'Wren Castellanos',
          subject: null,
          customerName: null,
          pigeonholeName: null,
        }),
      ),
    ).toBe('Autonomy for Billing set to Send by Wren');
  });

  it('still reads a draft-body edit over its conversation subject', () => {
    // The draft edit records its conversation; the subject form stays.
    expect(
      activityHeadline(
        row({
          entry: { action: 'edited', actorType: 'user', actorUserId: 'usr-wren' } as never,
          actorName: 'Wren Castellanos',
        }),
      ),
    ).toBe('Edited "Invite a teammate" by Wren');
  });

  it('falls back to the honest setting words when the detail is missing', () => {
    expect(
      activityHeadline(
        row({
          entry: { action: 'edited', actorType: 'user' } as never,
          subject: null,
          customerName: null,
          pigeonholeName: null,
        }),
      ),
    ).toBe('Edited a workspace setting');
  });
});

describe('settingsEditHeadline', () => {
  it('takes the first detail sentence without its period', () => {
    expect(
      settingsEditHeadline(
        'Pigeonhole Billing edited. Ami sorts new messages by the new description.',
      ),
    ).toBe('Pigeonhole Billing edited');
    expect(
      settingsEditHeadline(
        'Ami paused. Messages are still sorted, and nothing is drafted or sent.',
      ),
    ).toBe('Ami paused');
  });

  it('returns null when there is no detail', () => {
    expect(settingsEditHeadline(null)).toBeNull();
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

  it('names the approval instead of claiming a send-alone (AL-5)', () => {
    expect(activityChip('sent', 'ami', null, 'Imani Okoro')).toEqual({
      words: 'Sent after Imani approved',
      tone: 'green',
    });
  });

  it('notes a skipped message instead of staying silent (woc_er6)', () => {
    expect(activityChip('skipped', 'ami')).toEqual({ words: 'Skipped', tone: 'neutral' });
    expect(activityHeadline(row({ entry: { action: 'skipped', actorType: 'ami' } as never }))).toBe(
      'Skipped "Invite a teammate"',
    );
    expect(
      activityHeadline(
        row({ entry: { action: 'skipped', actorType: 'ami' } as never, subject: null }),
      ),
    ).toBe('Skipped a message');
  });
});

describe('splitActivityRows (CK-4)', () => {
  it('splits the log by who acted, keeping each side in order', () => {
    const rows = [
      row({
        entry: {
          ...row().entry,
          id: 'act-ami-1',
          actorType: 'ami',
          createdAt: new Date('2026-12-08T10:00:00Z'),
        },
      }),
      row({ entry: { ...row().entry, id: 'act-user-1', actorType: 'user', action: 'snoozed' } }),
      row({
        entry: {
          ...row().entry,
          id: 'act-ami-2',
          actorType: 'ami',
          createdAt: new Date('2026-12-08T10:05:00Z'),
        },
      }),
    ];
    const split = splitActivityRows(rows);
    expect(split.ami.map((r) => r.entry.id)).toEqual(['act-ami-1', 'act-ami-2']);
    expect(split.team.map((r) => r.entry.id)).toEqual(['act-user-1']);
  });

  it('puts a person\u2019s own Done and Reopen under the team, not under Ami', () => {
    const teamActions = ['snoozed', 'done', 'reopened'] as const;
    for (const action of teamActions) {
      const split = splitActivityRows([
        row({ entry: { ...row().entry, actorType: 'user', action } }),
      ]);
      expect(split.team).toHaveLength(1);
      expect(split.ami).toHaveLength(0);
    }
  });
});

describe('showRuleAddedNote (CK-10)', () => {
  it('shows the note only while the list is exactly one rule longer', () => {
    expect(showRuleAddedNote(3, 4)).toBe(true);
  });

  it('a removal shrinks the list and retires the stale note', () => {
    // Added when the list held 3; after removing any rule the list holds
    // 3 again — the "Rule added" line must not survive that.
    expect(showRuleAddedNote(3, 3)).toBe(false);
  });

  it('no note before the first add', () => {
    expect(showRuleAddedNote(null, 4)).toBe(false);
  });
});
