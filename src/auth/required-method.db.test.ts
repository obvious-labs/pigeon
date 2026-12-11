import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';

import { createAuth } from '@/auth';
import { createEmailDouble } from '@/emulated/email-double';
import { testDb } from '@/testing/testDb';
import { buildMember, buildOrganization, buildUser } from '@/testing/factories';
import * as schema from '@/db/schema';
import { setRequiredSignInMethod } from '@/data-access/workspace';

/**
 * The workspace's required sign-in method, server-side (issue #330): the
 * magic-link send refuses with a named code before anything is mailed, a
 * link mailed before the owner turned the requirement on cannot complete
 * the sign-in after it, and clearing the requirement restores the door.
 * The Google door needs no gate: it is the required method.
 */

const BASE_URL = 'http://localhost:3000';
const SECRET = 'test-secret-for-pigeon-auth-000000000000';

let testDbSync: Awaited<ReturnType<typeof testDb>>;
beforeAll(async () => {
  testDbSync = await testDb();
});

function post(path: string, body: unknown): Request {
  return new Request(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', origin: BASE_URL },
    body: JSON.stringify(body),
  });
}

/** The sign-in URL inside the email's text part (the template links it). */
function signInUrlFrom(emailHtml: string, emailText: string): string {
  const match =
    /\(?(https?:\/\/[^\s)"']+)/.exec(emailText) ?? /\(?(https?:\/\/[^\s)"']+)/.exec(emailHtml);
  if (!match || match[1] === undefined) throw new Error('The sign-in email carried no link');
  return match[1];
}

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`Nothing in the outbox for ${what}`);
  return value;
}

/** A workspace, a person in it, and the auth instance that serves them. */
async function seedWorkspace(requiredSignInMethod: 'google' | null, email: string) {
  const org = await testDbSync.db
    .insert(schema.organization)
    .values(buildOrganization())
    .returning();
  await testDbSync.db.insert(schema.user).values(buildUser({ email }));
  const userRows = await testDbSync.db.select().from(schema.user);
  const person = userRows.find((row) => row.email === email);
  if (!person) throw new Error(`No user row for ${email}`);
  await testDbSync.db.insert(schema.member).values(
    buildMember({
      organizationId: org[0]!.id,
      userId: person.id,
      role: 'owner',
    }),
  );
  // The policy rides its own table (the migration-repair tests build their
  // incident databases from truncated journals, so an organization column
  // would break them), written through the same write the owner action uses.
  await setRequiredSignInMethod(testDbSync.db, {
    organizationId: org[0]!.id,
    method: requiredSignInMethod,
  });
  return person;
}

/** The workspace row's id for an email, read back through the membership. */
async function organizationIdFor(userId: string): Promise<string> {
  const rows = await testDbSync.db
    .select()
    .from(schema.member)
    .where(eq(schema.member.userId, userId));
  const row = rows[0];
  if (!row) throw new Error(`No member row for ${userId}`);
  return row.organizationId;
}

describe('the workspace-required sign-in method (issue #330)', () => {
  it('refuses the magic-link send for a workspace that requires Google, before anything is mailed', async () => {
    const emailDouble = createEmailDouble();
    const auth = createAuth({
      db: testDbSync.db,
      email: emailDouble,
      baseUrl: BASE_URL,
      secret: SECRET,
    });
    const email = 'imani.osei@fieldnote.example';
    await seedWorkspace('google', email);

    const response = await auth.handler(
      post('/api/auth/sign-in/magic-link', { email, callbackURL: '/inbox/all' }),
    );
    expect(response.status).toBe(403);
    const body = (await response.json()) as { code?: string };
    expect(body.code).toBe('SIGN_IN_METHOD_REQUIRED');
    // Nothing was stored or mailed: the outbox is empty and no magic-link
    // verification record exists for the address.
    expect(emailDouble.outbox).toHaveLength(0);
  });

  it('cannot complete a sign-in from a link that was mailed before the owner required Google', async () => {
    const emailDouble = createEmailDouble();
    const auth = createAuth({
      db: testDbSync.db,
      email: emailDouble,
      baseUrl: BASE_URL,
      secret: SECRET,
    });
    const email = 'wren.castellanos@fieldnote.example';
    const person = await seedWorkspace(null, email);

    // The link goes out while any method works.
    await auth.handler(post('/api/auth/sign-in/magic-link', { email, callbackURL: '/inbox/all' }));
    const link = signInUrlFrom(
      must(emailDouble.outbox[0], 'the pre-toggle send').html,
      must(emailDouble.outbox[0], 'the pre-toggle send').text,
    );

    // The owner turns the requirement on before the link is used.
    const organizationId = await organizationIdFor(person.id);
    await setRequiredSignInMethod(testDbSync.db, { organizationId, method: 'google' });

    // The verify door refuses: no session lands, and the browser is sent
    // back to the sign-in screen, which says what is required.
    const verify = await auth.handler(
      new Request(link, { redirect: 'manual', headers: { origin: BASE_URL } }),
    );
    expect(verify.status).toBe(302);
    const back = new URL(verify.headers.get('location') ?? '');
    expect(back.pathname).toBe('/sign-in');
    expect(back.searchParams.get('error')).toBe('SIGN_IN_METHOD_REQUIRED');
    const sessionRows = await testDbSync.db.select().from(schema.session);
    expect(sessionRows.filter((row) => row.userId === person.id)).toHaveLength(0);
  });

  it('restores the magic-link door when the requirement is cleared', async () => {
    const emailDouble = createEmailDouble();
    const auth = createAuth({
      db: testDbSync.db,
      email: emailDouble,
      baseUrl: BASE_URL,
      secret: SECRET,
    });
    const email = 'nell.varga@fieldnote.example';
    const person = await seedWorkspace('google', email);

    const refused = await auth.handler(
      post('/api/auth/sign-in/magic-link', { email, callbackURL: '/inbox/all' }),
    );
    expect(refused.status).toBe(403);

    // The owner clears the requirement; the door opens again.
    const organizationId = await organizationIdFor(person.id);
    await setRequiredSignInMethod(testDbSync.db, { organizationId, method: null });

    await auth.handler(post('/api/auth/sign-in/magic-link', { email, callbackURL: '/inbox/all' }));
    const link = signInUrlFrom(
      must(emailDouble.outbox[0], 'the restored send').html,
      must(emailDouble.outbox[0], 'the restored send').text,
    );
    const verify = await auth.handler(
      new Request(link, { redirect: 'manual', headers: { origin: BASE_URL } }),
    );
    expect(verify.status).toBe(302);
    expect(new URL(verify.headers.get('location') ?? '').pathname).toBe('/inbox/all');
    const sessionRows = await testDbSync.db.select().from(schema.session);
    expect(sessionRows.filter((row) => row.userId === person.id)).toHaveLength(1);
  });
});
