import { beforeAll, describe, expect, it } from 'vitest';

import { testDb } from '@/testing/testDb';
import { buildMember, buildOrganization, buildUser } from '@/testing/factories';
import * as schema from '@/db/schema';
import { listOwnSessions, revokeOwnSessionRow } from '@/data-access/account';

/**
 * The person's own sessions (issue #330): the list reads the database
 * per request and shows only the active rows; the end-session write
 * deletes exactly the row it names, only when it belongs to the person
 * asking, and the deletion is a signed-out browser on the next request
 * because the auth layer re-reads the session row every time.
 */

let testDbSync: Awaited<ReturnType<typeof testDb>>;
beforeAll(async () => {
  testDbSync = await testDb();
});

/** A person with a workspace, and their id. */
async function seedPerson(email: string): Promise<string> {
  const org = await testDbSync.db
    .insert(schema.organization)
    .values(buildOrganization())
    .returning();
  await testDbSync.db.insert(schema.user).values(buildUser({ email }));
  const userRows = await testDbSync.db.select().from(schema.user);
  const person = userRows.find((row) => row.email === email);
  if (!person) throw new Error(`No user row for ${email}`);
  await testDbSync.db
    .insert(schema.member)
    .values(buildMember({ organizationId: org[0]!.id, userId: person.id }));
  return person.id;
}

/** A session row for the person, with a distinct token. */
async function seedSession(input: {
  userId: string;
  token: string;
  userAgent?: string;
  expiresAt?: Date;
  createdAt?: Date;
}): Promise<string> {
  const rows = await testDbSync.db
    .insert(schema.session)
    .values({
      id: `session-${input.token}`,
      userId: input.userId,
      token: input.token,
      userAgent: input.userAgent ?? null,
      ipAddress: '203.0.113.7',
      expiresAt: input.expiresAt ?? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      createdAt: input.createdAt,
    })
    .returning({ id: schema.session.id });
  return rows[0]!.id;
}

describe('the sessions screen behind the rows (issue #330)', () => {
  it('lists only the person’s active sessions, newest first', async () => {
    const userId = await seedPerson('active-sessions@example.com');
    const strangerId = await seedPerson('stranger-active@example.com');
    const older = await seedSession({
      userId,
      token: 'older',
      createdAt: new Date(Date.UTC(2026, 11, 10, 8, 0, 0)),
    });
    const newer = await seedSession({
      userId,
      token: 'newer',
      createdAt: new Date(Date.UTC(2026, 11, 11, 8, 0, 0)),
    });
    await seedSession({ userId, token: 'expired', expiresAt: new Date(Date.now() - 1000) });
    await seedSession({ userId: strangerId, token: 'foreign-user' });

    const rows = await listOwnSessions(testDbSync.db, userId);
    expect(rows.map((row) => row.id)).toEqual([newer, older]);
  });

  it('ends exactly the named session, and the browser is signed out on its next request', async () => {
    const userId = await seedPerson('end-session@example.com');
    const mine = await seedSession({ userId, token: 'mine' });
    const keep = await seedSession({ userId, token: 'keep' });

    const ended = await revokeOwnSessionRow(testDbSync.db, userId, mine);
    expect(ended).toBe(true);
    const remaining = await listOwnSessions(testDbSync.db, userId);
    expect(remaining.map((row) => row.id)).toEqual([keep]);
    // The auth layer's session lookup reads this table per request, so
    // the deleted row is the sign-out: nothing is left to resolve.
    const gone = await testDbSync.db.select().from(schema.session);
    expect(gone.map((row) => row.token)).not.toContain('mine');
  });

  it('refuses to end another person’s session or an invented one', async () => {
    const userId = await seedPerson('scoped-revoke@example.com');
    const strangerId = await seedPerson('stranger-scoped@example.com');
    await seedSession({ userId, token: 'scoped-mine' });
    const other = await seedSession({ userId: strangerId, token: 'scoped-other' });

    expect(await revokeOwnSessionRow(testDbSync.db, userId, other)).toBe(false);
    expect(await revokeOwnSessionRow(testDbSync.db, userId, 'no-such-session')).toBe(false);
    // The other person's row survived the scoped attempt.
    const rows = await testDbSync.db.select().from(schema.session);
    expect(rows.map((row) => row.id)).toContain(other);
  });
});
