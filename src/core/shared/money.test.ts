import { describe, expect, it } from 'vitest';

import { formatUsd } from './money';

describe('formatUsd (W-77)', () => {
  it('formats cents to the cent, never floats', () => {
    expect(formatUsd(14500)).toBe('$145.00');
    expect(formatUsd(2900)).toBe('$29.00');
    expect(formatUsd(1)).toBe('$0.01');
    expect(formatUsd(99)).toBe('$0.99');
  });

  it('refuses non-integer or negative cents', () => {
    expect(() => formatUsd(145.5)).toThrow();
    expect(() => formatUsd(-1)).toThrow();
  });
});
