import { describe, expect, it } from 'vitest';

import { canonicalQueueAddress } from '@/core/conversations/actions';

/**
 * CK-1's second half: a conversation action taken from a tab whose address
 * is stale (the pigeonhole's pre-canonicalization underscore spelling, or a
 * hole the conversation has since left) must hand back the conversation's
 * current queue address — the address the client follows after the action —
 * instead of re-rendering the stale route into a 404.
 */
describe('canonicalQueueAddress (CK-1)', () => {
  it("builds the address from the conversation's current hole, not the one the tab came from", () => {
    expect(canonicalQueueAddress('needs-a-human', 'conv-1')).toBe('/inbox/needs-a-human/conv-1');
    expect(canonicalQueueAddress('how-to', 'conv-2')).toBe('/inbox/how-to/conv-2');
  });

  it('sends an all-queue conversation back to /inbox/all', () => {
    expect(canonicalQueueAddress('all', 'conv-3')).toBe('/inbox/all/conv-3');
  });

  it('never emits an underscore segment, whatever spelling a stale tab carries', () => {
    // The stale tab's own spelling is deliberately never an input: the
    // address is derived from the server's row, so an underscore nameKey —
    // a legacy row — still cannot leak into the address.
    expect(canonicalQueueAddress('needs_a_human', 'conv-4')).toBe('/inbox/needs-a-human/conv-4');
  });
});
