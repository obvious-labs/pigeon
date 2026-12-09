import { describe, expect, it } from 'vitest';

import { syncedSegment } from './view';

describe('syncedSegment (W-55: the Notion card shows the live last-synced time)', () => {
  const now = new Date('2026-12-09T10:00:00.000Z');

  it('says "synced just now" while the sync is fresh', () => {
    expect(syncedSegment(new Date('2026-12-09T09:57:00.000Z'), now)).toBe('synced just now');
  });

  it('falls back to the clock time after the fresh window', () => {
    expect(syncedSegment(new Date('2026-12-08T09:00:00.000Z'), now)).toBe('synced Dec 8, 9:00 AM');
  });

  it('is null when the row has never synced', () => {
    expect(syncedSegment(null, now)).toBeNull();
  });
});
