import { describe, expect, it } from 'vitest';

import { hunchBannerLine, returnFlightDisarmedLine } from './copy';

/**
 * The UTC rule (core/shared/dates.ts): all calendar work is explicit UTC.
 * The disarmed line's same-day check and clock read local time; these
 * instants differ between UTC and America/New_York, so the local copy
 * fails them under TZ=America/New_York.
 */

// A UTC Dec 8 02:00 that is Dec 7 21:00 in New York.
const AT = new Date('2026-12-08T02:00:00Z');
const NOW = new Date('2026-12-08T12:00:00Z');

describe('returnFlightDisarmedLine', () => {
  it('says "today at" from the UTC calendar, not the server zone', () => {
    expect(returnFlightDisarmedLine('Wren', AT, NOW)).toBe(
      'Switched off by Wren, today at 2:00 AM. Switch it on to arm it again.',
    );
  });
});

describe('hunchBannerLine', () => {
  it('names teams only when every evidence identity is known (todo_9ZUL3BxR)', () => {
    expect(hunchBannerLine(4, "Can't paste images into invoices", true)).toBe(
      '"Can\'t paste images into invoices" from 4 different teams.',
    );
  });

  it('uses the neutral word for anonymous or mixed evidence (todo_9ZUL3BxR)', () => {
    expect(hunchBannerLine(5, 'I have a question about billing', false)).toBe(
      '"I have a question about billing" from 5 different visitors.',
    );
  });
});
