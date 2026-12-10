import { describe, expect, it } from 'vitest';

import type { QueueRowRaw } from '@/data-access/queue';

import { deriveStatusChip, toConversationRow } from './rows';

describe('deriveStatusChip (W-15)', () => {
  it('shows Needs you for a conversation nobody touched', () => {
    expect(deriveStatusChip({ hasActiveDraft: false, lastOutgoingSender: null })).toBe('Needs you');
  });

  it('shows Ami drafted when an active draft waits', () => {
    expect(deriveStatusChip({ hasActiveDraft: true, lastOutgoingSender: null })).toBe(
      'Ami drafted',
    );
  });

  it('shows Sent by Ami when Ami sent the last reply', () => {
    expect(deriveStatusChip({ hasActiveDraft: false, lastOutgoingSender: 'ami' })).toBe(
      'Sent by Ami',
    );
  });

  it('shows Sent by Wren when Wren sent the last reply, by her name (U-21)', () => {
    expect(
      deriveStatusChip({
        hasActiveDraft: false,
        lastOutgoingSender: 'user',
        lastOutgoingSenderName: 'Wren Castellanos',
      }),
    ).toBe('Sent by Wren');
  });

  it('names the person who actually replied, not the hole owner (U-21)', () => {
    expect(
      deriveStatusChip({
        hasActiveDraft: false,
        lastOutgoingSender: 'user',
        lastOutgoingSenderName: 'Imani Okafor',
      }),
    ).toBe('Sent by Imani');
  });

  it('stays truthful when the sender user row is gone (U-21)', () => {
    expect(
      deriveStatusChip({
        hasActiveDraft: false,
        lastOutgoingSender: 'user',
        lastOutgoingSenderName: null,
      }),
    ).toBe('Sent by a teammate');
  });

  it('draft beats reply: a follow-up draft waits on a person again', () => {
    expect(deriveStatusChip({ hasActiveDraft: true, lastOutgoingSender: 'ami' })).toBe(
      'Ami drafted',
    );
  });

  it('reads a holding line as a step back, never a send (AL-7)', () => {
    expect(
      deriveStatusChip({
        hasActiveDraft: false,
        lastOutgoingSender: 'ami',
        lastOutgoingIsHolding: true,
      }),
    ).toBe('Ami stepped back');
  });

  it('a real Ami send after a holding line reads Sent by Ami (AL-7)', () => {
    // The marker rides the LAST outgoing row: once Ami answers for real,
    // the newest reply is a send and the chip says so again.
    expect(
      deriveStatusChip({
        hasActiveDraft: false,
        lastOutgoingSender: 'ami',
        lastOutgoingIsHolding: false,
      }),
    ).toBe('Sent by Ami');
  });
});

/**
 * The slice of QueueRowRaw the row mapper reads. The conversation's full
 * select shape is irrelevant here — only the fields the chip and the
 * reason chip derive from.
 */
function rawRow(overrides: {
  lastOutgoingSender?: 'ami' | 'user' | null;
  lastOutgoingSenderName?: string | null;
  lastOutgoingIsHolding?: boolean | null;
  /** The conversation's handoff reason (W-34). */
  handoffReason?: string | null;
}): QueueRowRaw {
  const { handoffReason, ...rest } = overrides;
  return {
    conversation: {
      id: 'cnv-1',
      pigeonholeId: 'hole-1',
      subject: 'Pausing our plan for the summer',
      lastMessageAt: new Date('2026-12-08T12:00:00Z'),
      handoffReason: handoffReason ?? null,
      snoozedUntil: null,
    },
    customerName: 'Nell Abara',
    messageStart: 'We close the studio in July.',
    hasActiveDraft: false,
    lastOutgoingSender: null,
    lastOutgoingSenderName: null,
    lastOutgoingIsHolding: null,
    ...rest,
  } as unknown as QueueRowRaw;
}

describe('toConversationRow reason chip (AL-7, one chip per story)', () => {
  it('a holding-line row carries exactly one chip — the stepped-back words, never repeated', () => {
    // The ami_stepped_back handoff reason words the reason chip exactly
    // as the status chip does; on PR #249's first pass the row rendered
    // both ("Sent by Ami" green from the unbackfilled flag, "Ami stepped
    // back" solid from the reason). With the flag read, the status chip
    // owns the words and the reason chip adds nothing.
    const row = toConversationRow(
      rawRow({
        lastOutgoingSender: 'ami',
        lastOutgoingIsHolding: true,
        handoffReason: 'ami_stepped_back',
      }),
    );
    expect(row.chip).toBe('Ami stepped back');
    expect(row.reasonChip).toBeNull();
  });

  it('a step-back reason chip still renders when it adds words the status chip lacks', () => {
    // "Contract question" beside the step-back says why — W-34's second
    // chip is for the reason, not a repeat of the row's own words.
    const row = toConversationRow(
      rawRow({
        lastOutgoingSender: 'ami',
        lastOutgoingIsHolding: true,
        handoffReason: 'contract_question',
      }),
    );
    expect(row.chip).toBe('Ami stepped back');
    expect(row.reasonChip).toBe('Contract question');
  });

  it('a person’s later reply keeps the stepped-back reason chip beside the send', () => {
    // The marker rides the last outgoing row, so a person's answer takes
    // the status chip; the handoff's reason chip stands untouched.
    const row = toConversationRow(
      rawRow({
        lastOutgoingSender: 'user',
        lastOutgoingSenderName: 'Imani Okafor',
        lastOutgoingIsHolding: false,
        handoffReason: 'ami_stepped_back',
      }),
    );
    expect(row.chip).toBe('Sent by Imani');
    expect(row.reasonChip).toBe('Ami stepped back');
  });
});
