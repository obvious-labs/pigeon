import { describe, expect, it } from 'vitest';

import { AmiLeashedError, amiMaySend, assertAmiMaySend } from './leash';

/**
 * The leash (W-9): until "Release Ami", Ami sorts but sends nothing. These
 * tests hold the gate itself; the send paths that call it arrive with the
 * Ami answers track.
 */

const RELEASED_AT = new Date('2026-12-08T12:00:00Z');

describe('the leash gate (W-9)', () => {
  it('holds Ami while setup is unfinished', () => {
    expect(amiMaySend({ setupFinishedAt: null }, RELEASED_AT)).toBe(false);
    expect(() => assertAmiMaySend({ setupFinishedAt: null }, RELEASED_AT)).toThrow(AmiLeashedError);
    expect(() => assertAmiMaySend({ setupFinishedAt: null }, RELEASED_AT)).toThrow(
      'Ami is on the leash: setup is not finished, so Ami sorts but sends nothing.',
    );
  });

  it('lets Ami send once the release time has passed', () => {
    expect(amiMaySend({ setupFinishedAt: RELEASED_AT }, new Date('2026-12-08T12:00:01Z'))).toBe(
      true,
    );
    expect(() =>
      assertAmiMaySend({ setupFinishedAt: RELEASED_AT }, new Date('2026-12-08T12:00:01Z')),
    ).not.toThrow();
  });

  it('is exact at the release moment and refuses a backdated clock', () => {
    expect(amiMaySend({ setupFinishedAt: RELEASED_AT }, RELEASED_AT)).toBe(true);
    expect(amiMaySend({ setupFinishedAt: RELEASED_AT }, new Date('2026-12-08T11:59:59Z'))).toBe(
      false,
    );
  });
});
