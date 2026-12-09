import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { randomUUID } from 'node:crypto';

/**
 * The workspace helpers against a seeded workspace (OD4-06): the context
 * carries the signed-in person's own member row, and the seat lockout
 * refuses exactly the members W-71 says are over Fledgling's 2 seats.
 */
const mocked = vi.hoisted(() => ({
  session: { user: { id: '', email: '' } },
  db: null as Awaited<ReturnType<typeof testDb>>['db'] | null,
}));

vi.mock('@/auth/session', () => ({
  requireAuthSession: () => Promise.resolve(mocked.session),
}));
vi.mock('@/db', () => ({
  getDb: () => Promise.resolve(mocked.db),
}));

import { buildMember, buildOrganization, buildUser } from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import { member, organization, subscription, user } from '@/db/schema';
import { SeatLockedError, requireWritableSeat, requireWorkspaceContext } from './workspace';

describe('auth workspace helpers', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let ownerId: string;
  let firstJoinerId: string;
  let thirdMemberId: string;

  beforeEach(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
    mocked.db = db;

    const orgs = await db.insert(organization).values(buildOrganization()).returning();
    orgId = orgs[0]!.id;

    const [owner, firstJoiner, third] = await db
      .insert(user)
      .values([
        buildUser({ name: 'Owner' }),
        buildUser({ name: 'First joiner' }),
        buildUser({ name: 'Third member' }),
      ])
      .returning();
    ownerId = owner!.id;
    firstJoinerId = firstJoiner!.id;
    thirdMemberId = third!.id;

    // Created in join order, so the state machine's "person who joined
    // first" is the second row.
    await db
      .insert(member)
      .values([
        buildMember({ organizationId: orgId, userId: ownerId, role: 'owner' }),
        buildMember({ organizationId: orgId, userId: firstJoinerId, role: 'member' }),
        buildMember({ organizationId: orgId, userId: thirdMemberId, role: 'member' }),
      ]);
  });

  afterAll(async () => {
    await client.close();
  });

  describe('requireWorkspaceContext', () => {
    it('carries the db, the workspace and the person’s own member row', async () => {
      mocked.session = { user: { id: thirdMemberId, email: 'third@birdseed.example' } };
      const context = await requireWorkspaceContext();
      expect(context.organizationId).toBe(orgId);
      expect(context.userId).toBe(thirdMemberId);
      expect(context.member.userId).toBe(thirdMemberId);
      expect(context.member.role).toBe('member');
    });
  });

  describe('requireWritableSeat', () => {
    it('locks the third member out on Fledgling, owner and first joiner stay (W-71)', async () => {
      await db
        .insert(subscription)
        .values({ id: randomUUID(), organizationId: orgId, plan: 'fledgling' });

      await expect(
        requireWritableSeat({
          db,
          organizationId: orgId,
          userId: thirdMemberId,
          member: {} as never,
        }),
      ).rejects.toThrow(SeatLockedError);
      await expect(
        requireWritableSeat({
          db,
          organizationId: orgId,
          userId: ownerId,
          member: {} as never,
        }),
      ).resolves.toBeUndefined();
      await expect(
        requireWritableSeat({
          db,
          organizationId: orgId,
          userId: firstJoinerId,
          member: {} as never,
        }),
      ).resolves.toBeUndefined();
    });

    it('locks nobody out on a paid plan', async () => {
      await db
        .insert(subscription)
        .values({ id: randomUUID(), organizationId: orgId, plan: 'flock' });

      await expect(
        requireWritableSeat({
          db,
          organizationId: orgId,
          userId: thirdMemberId,
          member: {} as never,
        }),
      ).resolves.toBeUndefined();
    });

    it('treats a workspace with no subscription row as Fledgling', async () => {
      await expect(
        requireWritableSeat({
          db,
          organizationId: orgId,
          userId: thirdMemberId,
          member: {} as never,
        }),
      ).rejects.toThrow(SeatLockedError);
    });
  });
});
