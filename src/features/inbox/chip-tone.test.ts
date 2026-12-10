import { describe, expect, it } from 'vitest';

import { chipToneFor } from './chip-tone';

describe('chipToneFor (AL-7)', () => {
  it('reads a holding line as orange, never the green of a send', () => {
    // PR #249's production finding: the stepped-back chip reached the list
    // through the reason-chip path, which renders hardcoded solid — the
    // status chip's orange mapping never got its turn. This pins the
    // status chip's tone: a handoff does not wear a send's green.
    expect(chipToneFor('Ami stepped back')).toBe('orange');
  });

  it('keeps a real Ami send green', () => {
    expect(chipToneFor('Sent by Ami')).toBe('green');
  });
});
