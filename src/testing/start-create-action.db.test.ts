import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

// The action reads the session and the module db handle through singletons;
// a db test has neither, so both stand in here while everything under the
// action (the ensure, the membership read, the writes) stays real.
const sessionMock = vi.hoisted(() => ({ user: { id: '', email: '' } }));
const dbMock = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('@/auth/session', () => ({
  requireAuthSession: () => Promise.resolve(sessionMock),
}));
vi.mock('@/db', () => ({
  getDb: () => dbMock.db,
}));

import { createFirstWorkspaceAction } from '@/app/start/actions';
import { ensureWorkspaceForUser } from '@/core/setup/service';
import { buildUser } from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import { member, organization, user } from '@/db/schema';
import { WORKSPACE_NAME_ERROR } from '@/core/shared/text';

/**
 * The create-or-join action over PGlite (S-3, the re-walk's F-B): the
 * workspace the person names is the one that comes into being, the email
 * rule never overrides their words, and a person who already belongs to a
 * workspace is routed onward, never handed a second one. This is the pin
 * behind "a person's first workspace is the one they create; no extras".
 */
describe('the create-or-join action (S-3)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let userId: string;
  let email: string;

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
    dbMock.db = db;
    const users = await db
      .insert(user)
      .values(buildUser({ name: 'Starter', email: 'starter@birdseed.example' }))
      .returning();
    userId = users[0]!.id;
    email = users[0]!.email;
    sessionMock.user = { id: userId, email };
  });

  it('creates the workspace the person named, not the email rule', async () => {
    const result = await createFirstWorkspaceAction('  Bird Seed  ');

    expect(result).toMatchObject({ ok: true, data: { url: '/onboarding' } });
    const orgs = await db
      .select()
      .from(organization)
      .innerJoin(member, eq(member.organizationId, organization.id))
      .where(eq(member.userId, userId));
    expect(orgs).toHaveLength(1);
    expect(orgs[0]!.organization.name).toBe('Bird Seed');
    expect(orgs[0]!.member.role).toBe('owner');
  });

  it('hands back no second workspace when the person already belongs to one', async () => {
    // The first create went through; a stale screen or a double submit
    // must not mint another.
    await ensureWorkspaceForUser(db, { id: userId, email });
    const before = await db.select().from(organization);

    const result = await createFirstWorkspaceAction('A Second Flock');

    expect(result).toMatchObject({ ok: true, data: { url: '/inbox/all' } });
    const after = await db.select().from(organization);
    expect(after).toHaveLength(before.length);
  });

  it('refuses a blank or overlong name with the field words before any write', async () => {
    for (const typed of ['', '   ', 'x'.repeat(61)]) {
      const result = await createFirstWorkspaceAction(typed);
      expect(result).toEqual({ ok: false, error: WORKSPACE_NAME_ERROR });
    }
    const orgs = await db.select().from(organization);
    expect(orgs).toHaveLength(0);
  });
});
