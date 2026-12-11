import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

// The action reads the session and the module db handle through singletons;
// a db test has neither, so both stand in here while everything under the
// action (the sole-ownership gate, the email match, the delete) stays real.
const sessionMock = vi.hoisted(() => ({ user: { id: '', email: '' } }));
const dbMock = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('@/auth/session', () => ({
  requireAuthSession: () => Promise.resolve(sessionMock),
}));
vi.mock('@/db', () => ({
  getDb: () => dbMock.db,
}));

import { deleteWorkspacelessAccountAction } from '@/app/start/actions';
import { DELETE_ACCOUNT_EMAIL_MISMATCH, soleOwnerRefusal } from '@/core/account/deletion';
import { buildOrganization, buildUser } from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import { member, organization, user } from '@/db/schema';
import { randomUUID } from 'node:crypto';

/**
 * The /start screen's account deletion (F-G): a workspaceless account is
 * deletable outright, the typed confirmation is checked against the
 * database's own record of the email, and the sole-ownership gate still
 * stands. This pins the reachability fix's act: the person the phantom-
 * workspace fix left on /start can end their account from there.
 */
describe('the workspaceless account deletion action (F-G)', () => {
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
      .values(buildUser({ name: 'Shells', email: 'shells@birdseed.example' }))
      .returning();
    userId = users[0]!.id;
    email = users[0]!.email;
    sessionMock.user = { id: userId, email };
  });

  it('deletes the workspaceless account when the typed email matches', async () => {
    const result = await deleteWorkspacelessAccountAction({
      typedEmail: ' shells@birdseed.example ',
    });

    expect(result).toEqual({ ok: true, data: null });
    const rows = await db.select().from(user).where(eq(user.id, userId));
    expect(rows).toHaveLength(0);
  });

  it('refuses a mismatched email with the address words, deleting nothing', async () => {
    const result = await deleteWorkspacelessAccountAction({
      typedEmail: 'other@birdseed.example',
    });

    expect(result).toEqual({ ok: false, error: DELETE_ACCOUNT_EMAIL_MISMATCH });
    const rows = await db.select().from(user).where(eq(user.id, userId));
    expect(rows).toHaveLength(1);
  });

  it('refuses a blank typed confirmation before any read', async () => {
    const result = await deleteWorkspacelessAccountAction({ typedEmail: '   ' });

    expect(result.ok).toBe(false);
    const rows = await db.select().from(user).where(eq(user.id, userId));
    expect(rows).toHaveLength(1);
  });

  it('refuses a sole owner with the transfer sentence, deleting nothing', async () => {
    // The stale-screen guard: the person created a workspace after the
    // page rendered, and the gate must not act behind its refusal.
    const org = (await db.insert(organization).values([buildOrganization()]).returning())[0]!;
    await db.insert(member).values([
      {
        id: randomUUID(),
        organizationId: org.id,
        userId,
        role: 'owner',
      },
    ]);

    const result = await deleteWorkspacelessAccountAction({ typedEmail: email });

    expect(result).toEqual({ ok: false, error: soleOwnerRefusal(org.name) });
    const rows = await db.select().from(user).where(eq(user.id, userId));
    expect(rows).toHaveLength(1);
  });
});
