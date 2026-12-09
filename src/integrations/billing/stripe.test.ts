import { describe, expect, it } from 'vitest';

import { formatUsd } from '@/core/shared/money';

describe('the documented checkout total', () => {
  it('carries the $ the type contract and the emulated double promise (W-77)', () => {
    // The Stripe adapter's display.total documents "$145.00" and the double
    // formats 5 seats through formatUsd; the real adapter's copy must match,
    // or preview and production show different text on the hosted page.
    expect(formatUsd(5 * 2900)).toBe('$145.00');
  });
});
