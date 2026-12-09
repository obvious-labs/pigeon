import { describe, expect, it } from 'vitest';

import { arrivalCounts, flockUpdateLine, memberVia, sinceChipWord } from './view';

/**
 * The UTC rule (core/conversations/format.ts, core/shared/dates.ts): all
 * calendar work is explicit UTC, because day boundaries and day names must
 * not shift with the server's zone. These tests pin instants whose UTC
 * calendar day differs from the America/New_York day, so a formatter that
 * reads local time fails them (run the suite with TZ=America/New_York to
 * see the difference; on a UTC machine the unfixed code passes silently).
 */

// A UTC Monday 02:00 that is Sunday 21:00 in New York.
const MONDAY_0200Z = new Date('2026-12-07T02:00:00Z');
// A UTC Thursday 02:00 that is Wednesday 21:00 in New York.
const THURSDAY_0200Z = new Date('2026-12-03T02:00:00Z');
// A UTC Nov 23 00:30 that is Nov 22 19:30 in New York.
const NOV23_0030Z = new Date('2026-11-23T00:30:00Z');
const TUESDAY_NOONZ = new Date('2026-12-08T12:00:00Z');

describe('sinceChipWord', () => {
  it('names the UTC weekday inside the week, not the server-zone weekday', () => {
    expect(sinceChipWord(THURSDAY_0200Z, TUESDAY_NOONZ)).toBe('Thursday');
  });

  it('formats the UTC month-day for older dates, not the server-zone date', () => {
    expect(sinceChipWord(NOV23_0030Z, TUESDAY_NOONZ)).toBe('Nov 23');
  });
});

describe('memberVia', () => {
  it('reads the day from UTC, not the server zone', () => {
    expect(memberVia('gmail', MONDAY_0200Z, TUESDAY_NOONZ)).toBe('Gmail, Mon');
  });
});

describe('arrivalCounts', () => {
  it('buckets by the UTC calendar day', () => {
    // 02:00Z on Dec 8 is Dec 7 in New York: the local-time copy counts it
    // on the previous bar.
    expect(arrivalCounts([new Date('2026-12-08T02:00:00Z')], TUESDAY_NOONZ)).toEqual([0, 0, 0, 1]);
  });
});

describe('flockUpdateLine', () => {
  it('names the UTC weekday for a sent update', () => {
    expect(
      flockUpdateLine({
        body: 'Shipped the fix.',
        sentByName: 'Wren',
        toldCount: 5,
        createdAt: MONDAY_0200Z,
        now: TUESDAY_NOONZ,
      }),
    ).toBe('“Shipped the fix.” Sent to all on Monday.');
  });
});
