/**
 * CK-5's zone source: the request's viewer timezone (Vercel's header)
 * words the snooze; anything unrecognizable falls back to the demo
 * workspace's UTC, which is what the seed's fake clock expects.
 */
import { describe, expect, it } from 'vitest';

import { viewerTimeZoneFromHeader } from './viewer-zone';

describe('viewerTimeZoneFromHeader', () => {
  it('passes a real IANA zone through', () => {
    expect(viewerTimeZoneFromHeader('America/New_York')).toBe('America/New_York');
    expect(viewerTimeZoneFromHeader('Asia/Tokyo')).toBe('Asia/Tokyo');
  });

  it('falls back to UTC on a missing or junk header', () => {
    expect(viewerTimeZoneFromHeader(null)).toBe('UTC');
    expect(viewerTimeZoneFromHeader(undefined)).toBe('UTC');
    expect(viewerTimeZoneFromHeader('Mars/Olympus_Mons')).toBe('UTC');
    expect(viewerTimeZoneFromHeader('')).toBe('UTC');
  });
});
