/**
 * The demo workspace's shell counts (W-12, Q-6): the Bird Seed seed must
 * still feed the sidebar its exact prototype numbers once the counts are
 * live — the fix for W-63 must not break the seed. Runs on its own PGlite
 * because the seed resets every table.
 */
import { describe, expect, beforeAll, test } from 'vitest';

import { organization } from '@/db/schema';
import { resetWorkspace } from '@/db/seed/seedWorkspace';
import { testDb, type TestDb } from '@/testing/testDb';
import { getShellCounts } from './counts';

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) {
    throw new Error(`${what} missing`);
  }
  return value;
}

describe("the demo workspace feeds the sidebar W-12's exact numbers", () => {
  let harness: TestDb;
  let orgId: string;

  beforeAll(async () => {
    harness = await testDb();
    await resetWorkspace(harness.db);
    const orgs = await harness.db.select().from(organization);
    orgId = must(must(orgs[0], 'organization'), 'organization').id;
  });

  test('W-12: Inbox 61, Flocks 3, Ami 6 drafts, Connectors 6 of 6', async () => {
    const counts = await getShellCounts(harness.db, orgId);
    expect(counts.inboxOpen).toBe(61);
    expect(counts.flocksInAir).toBe(3);
    expect(counts.amiDrafts).toBe(6);
    expect(counts.connectorsConnected).toBe(6);
    expect(counts.connectorsTotal).toBe(6);
  });
});
