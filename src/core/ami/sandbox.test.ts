/**
 * Pins the sorting sandbox's verdict words (CK-12, production walk): the
 * why carries the sort's own reason — the panel promises "see where it
 * would land, and why" — and a hole routed to nobody never draws an
 * autonomy guide that would promise a draft for a hole no one reads.
 */
import { describe, expect, it } from 'vitest';

import { liveVerdict } from './sandbox';

describe('liveVerdict (CK-12)', () => {
  it('leads the why with the sort\u2019s own reason', () => {
    const verdict = liveVerdict('Billing', 92, 'draft_only', 'Charges and card questions', null);
    expect(verdict.why).toBe('Charges and card questions. Sorted by Ami, 92% sure.');
  });

  it('keeps an honest why when the sort gave no reason', () => {
    const verdict = liveVerdict('Billing', 60, 'draft_only', null, null);
    expect(verdict.why).toBe('Sorted by Ami, 60% sure.');
  });

  it('a nobody destination draws the no-draft line, not an autonomy guide', () => {
    // Shooed sends to nobody: promising "Ami drafts a reply" for it was
    // the walked build's bug.
    const verdict = liveVerdict('Shooed', 88, 'send', 'Not a customer', 'nobody');
    expect(verdict.next).toBe('No reply is drafted — messages here reach no one.');
  });

  it('an owned hole draws the autonomy guide', () => {
    const verdict = liveVerdict('Billing', 92, 'send', 'Charges', 'ami');
    expect(verdict.next).not.toContain('No reply');
  });
});
