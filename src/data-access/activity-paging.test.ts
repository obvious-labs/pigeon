import { describe, expect, it } from 'vitest';

import {
  ACTIVITY_PAGE_SIZE,
  decodeActivityCursor,
  encodeActivityCursor,
  nextActivityCursor,
} from './activity-paging';

const at = new Date('2026-12-10T10:00:00.000Z');

describe('activity log paging (todo_FcBLXcfK)', () => {
  it('round-trips a cursor through its opaque string', () => {
    const cursor = { createdAt: at, id: 'abc-123' };
    expect(decodeActivityCursor(encodeActivityCursor(cursor))).toEqual(cursor);
  });

  it('rejects malformed cursor strings as null, never a guess', () => {
    expect(decodeActivityCursor('')).toBeNull();
    expect(decodeActivityCursor('not a cursor')).toBeNull();
    expect(decodeActivityCursor('::abc')).toBeNull();
    expect(decodeActivityCursor(`${at.toISOString()}::`)).toBeNull();
    expect(decodeActivityCursor('not-a-date::abc')).toBeNull();
  });

  it("names the page size once, at the feed's former default", () => {
    expect(ACTIVITY_PAGE_SIZE).toBe(30);
  });

  it('ends the log on a short page: fewer rows than the page size is the end', () => {
    const rows = Array.from({ length: ACTIVITY_PAGE_SIZE - 1 }, (_, i) => ({
      createdAt: new Date(at.getTime() - i * 1000),
      id: `id-${i}`,
    }));
    expect(nextActivityCursor(rows)).toBeNull();
  });

  it('hands the last row back as the cursor at an exact page boundary', () => {
    const rows = Array.from({ length: ACTIVITY_PAGE_SIZE }, (_, i) => ({
      createdAt: new Date(at.getTime() - i * 1000),
      id: `id-${i}`,
    }));
    const last = rows[rows.length - 1]!;
    expect(nextActivityCursor(rows)).toBe(encodeActivityCursor(last));
  });

  it('shows the end for an empty log too', () => {
    expect(nextActivityCursor([])).toBeNull();
  });
});
