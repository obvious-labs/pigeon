import { describe, expect, it } from 'vitest';

import { deriveStatusChip } from './rows';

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

  it('shows Sent by Wren when a person sent the last reply', () => {
    expect(deriveStatusChip({ hasActiveDraft: false, lastOutgoingSender: 'user' })).toBe(
      'Sent by Wren',
    );
  });

  it('draft beats reply: a follow-up draft waits on a person again', () => {
    expect(deriveStatusChip({ hasActiveDraft: true, lastOutgoingSender: 'ami' })).toBe(
      'Ami drafted',
    );
  });
});
