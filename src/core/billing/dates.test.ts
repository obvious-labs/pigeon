import { describe, expect, it } from 'vitest';

import { nextMonthlyPeriodEnd } from './dates';

describe('nextMonthlyPeriodEnd', () => {
  it('runs one calendar month: the same UTC day and time next month', () => {
    expect(nextMonthlyPeriodEnd(new Date('2026-12-09T15:04:05.123Z'))).toEqual(
      new Date('2027-01-09T15:04:05.123Z'),
    );
  });

  it('crosses the year boundary', () => {
    expect(nextMonthlyPeriodEnd(new Date('2026-12-31T00:00:00Z'))).toEqual(
      new Date('2027-01-31T00:00:00Z'),
    );
  });

  it('clamps to the month a Jan 31 period would run into', () => {
    expect(nextMonthlyPeriodEnd(new Date('2027-01-31T12:00:00Z'))).toEqual(
      new Date('2027-02-28T12:00:00Z'),
    );
    // The leap year gets its extra day.
    expect(nextMonthlyPeriodEnd(new Date('2028-01-31T12:00:00Z'))).toEqual(
      new Date('2028-02-29T12:00:00Z'),
    );
  });

  it('never shifts the clock a raw 30-day ms count would', () => {
    // From Jan 30, +30 × 24h lands Mar 1 at 12:00; one calendar month is
    // clamped into February instead.
    expect(nextMonthlyPeriodEnd(new Date('2027-01-30T12:00:00Z'))).toEqual(
      new Date('2027-02-28T12:00:00Z'),
    );
  });

  it('leaves the input untouched', () => {
    const from = new Date('2026-12-09T08:00:00Z');
    nextMonthlyPeriodEnd(from);
    expect(from).toEqual(new Date('2026-12-09T08:00:00Z'));
  });
});
