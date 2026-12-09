import { describe, expect, it } from 'vitest';

import { sameUtcDay, shiftUtcDays, utcDateKey } from './dates';

describe('utcDateKey', () => {
  it('is the y-m-d of the instant in UTC, never the server zone', () => {
    expect(utcDateKey(new Date('2026-12-09T00:30:00Z'))).toBe('2026-12-09');
    expect(utcDateKey(new Date('2026-12-09T23:30:00Z'))).toBe('2026-12-09');
  });
});

describe('shiftUtcDays', () => {
  it('shifts on the UTC calendar and leaves the input untouched', () => {
    const at = new Date('2026-12-01T12:00:00Z');
    expect(utcDateKey(shiftUtcDays(at, -1))).toBe('2026-11-30');
    expect(at.toISOString()).toBe('2026-12-01T12:00:00.000Z');
  });

  it('crosses month and year boundaries correctly', () => {
    expect(utcDateKey(shiftUtcDays(new Date('2027-01-01T00:00:00Z'), -1))).toBe('2026-12-31');
    expect(utcDateKey(shiftUtcDays(new Date('2026-02-28T00:00:00Z'), 1))).toBe('2026-03-01');
  });
});

describe('sameUtcDay', () => {
  it('is true within one UTC day and false across its boundary', () => {
    expect(sameUtcDay(new Date('2026-12-09T00:00:00Z'), new Date('2026-12-09T23:59:59Z'))).toBe(
      true,
    );
    expect(sameUtcDay(new Date('2026-12-09T23:59:59Z'), new Date('2026-12-10T00:00:00Z'))).toBe(
      false,
    );
  });
});
