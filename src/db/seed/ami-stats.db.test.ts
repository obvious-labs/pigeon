/**
 * W-41's fresh-seed regression (T6 walk, 2026-12-09): the Ami screen's
 * stats on a fresh Bird Seed must read the criterion's numbers — 14
 * drafted for a person to approve, 6 handed to a human, a 2-minute
 * typical first reply — anchored to the seed's demo day, not dragged to
 * a zero day by bookkeeping. The walked build (e215a478) predates the
 * anchor fix and drew 0/0/0/em-dash here.
 *
 * Answered alone was 38 when the criterion was written; W-8 excludes the
 * handoff holding replies (the seed's 6 handoffs each sent one), so the
 * honest count is 32. A holding reply is a handoff, not an answer.
 *
 * Reads the seed only; writes nothing.
 */
import { beforeAll, describe, expect, test } from 'vitest';

import { getAmiDayStats, getLatestAmiWorkAt } from '@/data-access/ami';
import { resetWorkspace } from './seedWorkspace';
import { testDb, type TestDb } from '@/testing/testDb';

let harness: TestDb;

beforeAll(async () => {
  harness = await testDb();
  await resetWorkspace(harness.db);
});

describe('fresh Bird Seed Ami stats (W-41)', () => {
  test('the anchor is the seed demo day, where Ami worked', async () => {
    const latest = await getLatestAmiWorkAt(harness.db, 'org-birdseed');
    expect(latest).not.toBeNull();
    expect(latest?.toISOString().slice(0, 10)).toBe('2026-12-08');
  });

  test('the screen reads the criterion numbers: 32 / 14 / 6 / 2 min (W-8: 32, was 38)', async () => {
    // The clock the checker walked at: the UTC morning after the demo day.
    const stats = await getAmiDayStats(
      harness.db,
      'org-birdseed',
      new Date('2026-12-09T04:00:00Z'),
    );
    expect(stats.anchorDay.toISOString().slice(0, 10)).toBe('2026-12-08');
    // The seed's 6 handoffs each sent a holding reply; W-8 stops counting
    // them as answered alone.
    expect(stats.answeredAlone).toBe(32);
    expect(stats.drafted).toBe(14);
    expect(stats.handedOff).toBe(6);
    expect(stats.firstReplyMinutes).toBe(2);
  });
});
