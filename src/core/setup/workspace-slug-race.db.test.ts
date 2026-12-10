import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The S-1 slug-race regression (the Dec 10 settings-screen React #441):
 * the (app) layout and a page — or two requests in one sign-in's redirect
 * chain — can run ensureWorkspaceForUser concurrently. Both read no
 * workspace, both compute the same first free slug, and the loser's insert
 * hits the organization_slug_unique index. Before the fix that Postgres
 * 23505 escaped the server render as a client minified React #441 (the
 * digest the checker captured was exactly this shape); after it the loser
 * re-reads the winner's membership and resolves to the same workspace.
 *
 * The race is simulated deterministically: the loser's initial read is
 * stubbed to the empty pre-commit view, its slug is pinned to the one the
 * winner takes, and the winner's full commit (org + owner member) lands
 * before the loser's insert runs. Without the fix the ensure call throws
 * the unique violation and this test fails.
 */

const raceState = vi.hoisted(() => ({ reads: 0 }));

vi.mock('@/data-access/setup', async (importOriginal) => {
  const actual = await importOriginal<typeof setupDataAccess>();
  return {
    ...actual,
    // Call 1 is the loser's initial read — the pre-commit view, empty.
    // Call 2 is the fix's re-read, which must see the winner's membership.
    listOrganizationsForUser: vi.fn(
      (...args: Parameters<typeof actual.listOrganizationsForUser>) =>
        raceState.reads++ === 0 ? Promise.resolve([]) : actual.listOrganizationsForUser(...args),
    ),
    // The slug the loser computed before the winner's commit landed, so the
    // insert collides with the winner's org on the unique index.
    firstFreeSlug: vi.fn(() => Promise.resolve('acme')),
  };
});

import type * as setupDataAccess from '@/data-access/setup';
import { buildMember, buildOrganization, buildUser } from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import { member, organization, user } from '@/db/schema';
import { ensureWorkspaceForUser } from './service';

describe('ensureWorkspaceForUser when the create loses the slug race (S-1)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  afterAll(async () => {
    await client.close();
  });

  beforeEach(async () => {
    await truncateAll(db);
    raceState.reads = 0;
  });

  it('resolves the winner instead of crashing the render on the unique violation', async () => {
    const [person] = await db
      .insert(user)
      .values(buildUser({ name: 'Racer', email: 'racer@acme.example' }))
      .returning();
    const personId = person!.id;

    // The winner: the parallel render that committed first, org plus owner
    // membership, taking the slug the loser also computed.
    const [winner] = await db
      .insert(organization)
      .values(buildOrganization({ name: 'Acme', slug: 'acme' }))
      .returning();
    await db.insert(member).values(buildMember({ organizationId: winner!.id, userId: personId }));

    // The loser: same person, pre-commit read, pinned colliding slug.
    const result = await ensureWorkspaceForUser(db, {
      id: personId,
      email: 'racer@acme.example',
    });

    // The loser resolves to the winner's workspace — the person still has
    // exactly one membership, and no second org was created.
    expect(result.id).toBe(winner!.id);
    const memberships = await db.select().from(member);
    expect(memberships).toHaveLength(1);
    expect(memberships[0]!.organizationId).toBe(winner!.id);
  });
});
