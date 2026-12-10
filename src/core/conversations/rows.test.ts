import { describe, expect, it } from 'vitest';

import { deriveStatusChip } from './rows';

describe('deriveStatusChip (W-15)', () => {
  it('shows Needs you for a conversation nobody touched', () => {
    expect(
      deriveStatusChip({ handedOff: false, hasActiveDraft: false, lastOutgoingSender: null }),
    ).toBe('Needs you');
  });

  it('shows Needs you for a handed-off thread whose last outgoing is Ami (W-3)', () => {
    // A handoff whose only outgoing is Ami's holding line is still owed a
    // person's reply: the chip reads as untouched, not as sent by Ami.
    expect(
      deriveStatusChip({ handedOff: true, hasActiveDraft: false, lastOutgoingSender: 'ami' }),
    ).toBe('Needs you');
  });

  it('shows Ami drafted when an active draft waits', () => {
    expect(
      deriveStatusChip({ handedOff: false, hasActiveDraft: true, lastOutgoingSender: null }),
    ).toBe('Ami drafted');
  });

  it('shows Sent by Ami when Ami sent the last reply', () => {
    expect(
      deriveStatusChip({ handedOff: false, hasActiveDraft: false, lastOutgoingSender: 'ami' }),
    ).toBe('Sent by Ami');
  });

  it('shows Sent by Wren when Wren sent the last reply, by her name (U-21)', () => {
    expect(
      deriveStatusChip({
        handedOff: false,
        hasActiveDraft: false,
        lastOutgoingSender: 'user',
        lastOutgoingSenderName: 'Wren Castellanos',
      }),
    ).toBe('Sent by Wren');
  });

  it('names the person who actually replied, not the hole owner (U-21)', () => {
    expect(
      deriveStatusChip({
        handedOff: false,
        hasActiveDraft: false,
        lastOutgoingSender: 'user',
        lastOutgoingSenderName: 'Imani Okafor',
      }),
    ).toBe('Sent by Imani');
  });

  it('stays truthful when the sender user row is gone (U-21)', () => {
    expect(
      deriveStatusChip({
        handedOff: false,
        hasActiveDraft: false,
        lastOutgoingSender: 'user',
        lastOutgoingSenderName: null,
      }),
    ).toBe('Sent by a teammate');
  });

  it('draft beats reply: a follow-up draft waits on a person again', () => {
    expect(
      deriveStatusChip({ handedOff: false, hasActiveDraft: true, lastOutgoingSender: 'ami' }),
    ).toBe('Ami drafted');
  });
});
