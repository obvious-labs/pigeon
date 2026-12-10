import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';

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
  readAuthSession: () => Promise.resolve(mocked.session),
}));
vi.mock('@/db', () => ({
  getDb: () => Promise.resolve(mocked.db),
}));

import { buildMember, buildOrganization, buildUser } from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import { member, organization, subscription, user } from '@/db/schema';
import { WorkspaceMissingError } from '@/core/workspace';
import {
  SeatLockedError,
  requireWritableSeat,
  requireWorkspaceContext,
  requireWorkspaceContextForApi,
} from './workspace';

describe('auth workspace helpers', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let ownerId: string;
  let firstJoinerId: string;
  let thirdMemberId: string;

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  beforeEach(async () => {
    await truncateAll(db);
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

    // S-1: the (app) layout and its pages render in parallel, so a page's
    // resolve can read before the layout's ensureWorkspaceForUser commits.
    // The create-on-miss page path must create the workspace and resolve
    // instead of throwing the missing-workspace error.
    it('creates on miss: a signed-in person with no workspace gets one (S-1)', async () => {
      const [newcomer] = await db
        .insert(user)
        .values(buildUser({ name: 'Newcomer', email: 'newcomer@birdseed.example' }))
        .returning();
      mocked.session = { user: { id: newcomer!.id, email: newcomer!.email } };

      const context = await requireWorkspaceContext();

      // The workspace exists, with the person as its owner, and the context
      // resolves to it.
      const memberships = await db.select().from(member).where(eq(member.userId, newcomer!.id));
      expect(memberships).toHaveLength(1);
      expect(memberships[0]!.role).toBe('owner');
      expect(context.organizationId).toBe(memberships[0]!.organizationId);
      expect(context.member.userId).toBe(newcomer!.id);
    });
  });

  describe('requireWorkspaceContextForApi', () => {
    it('still throws the missing-workspace error for a person with none (S-1)', async () => {
      const [stranger] = await db
        .insert(user)
        .values(buildUser({ name: 'Stranger', email: 'stranger@birdseed.example' }))
        .returning();
      mocked.session = { user: { id: stranger!.id, email: stranger!.email } };

      // The API edge throws the domain error; it does not create.
      await expect(requireWorkspaceContextForApi()).rejects.toThrow(WorkspaceMissingError);

      // Prove creation did not happen for the API edge.
      const memberships = await db.select().from(member).where(eq(member.userId, stranger!.id));
      expect(memberships).toHaveLength(0);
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
