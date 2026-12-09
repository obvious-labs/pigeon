import { beforeAll, describe, expect, it } from 'vitest';

import { createAuth, SIGN_IN_LINK_TTL_SECONDS } from '@/auth';
import { createEmailDouble } from '@/test-support/email-double';
import { testDb } from '@/testing/testDb';
import { buildMember, buildOrganization, buildUser } from '@/testing/factories';
import { PIGEON_SENDER } from '@/emails/pigeon';
import * as schema from '@/db/schema';

/**
 * The sign-in flows end to end against PGlite and the emulated email
 * connector (criterion 7): the exact one email per send (W-2), identical
 * treatment of unknown addresses (W-3), a single-use verification link whose
 * lifetime is the 15-minute TTL, and the Google authorize redirect asking
 * only identity scopes (W-4). The database and handler are the same wiring
 * the deployed app runs.
 */

const BASE_URL = 'http://localhost:3000';
const SECRET = 'test-secret-for-pigeon-auth-000000000000';

function createTestAuth(
  emailDouble = createEmailDouble(),
  google?: { clientId: string; clientSecret: string },
) {
  const { db } = testDbSync;
  return {
    auth: createAuth({ db, email: emailDouble, baseUrl: BASE_URL, secret: SECRET, google }),
    email: emailDouble,
  };
}

// testDb() is async; resolve it once per file before the cases run.
let testDbSync: Awaited<ReturnType<typeof testDb>>;
beforeAll(async () => {
  testDbSync = await testDb();
});

function post(path: string, body: unknown, origin = BASE_URL): Request {
  return new Request(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', origin },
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

describe('magic-link sign-in (W-2, W-3)', () => {
  it('sends exactly one sign-in email from Pigeon with the subject per the emails prototype', async () => {
    const { auth, email } = createTestAuth();
    const response = await auth.handler(
      post('/api/auth/sign-in/magic-link', {
        email: 'wren.castellanos@birdseed.example',
        errorCallbackURL: '/sign-in',
      }),
    );
    expect(response.ok).toBe(true);
    expect(email.outbox).toHaveLength(1);
    const sent = must(email.outbox[0], 'the sign-in send');
    expect(sent.from).toBe(PIGEON_SENDER);
    expect(sent.to).toBe('wren.castellanos@birdseed.example');
    expect(sent.subject).toBe('Your sign-in link for Pigeon');
    expect(sent.html).toContain('Sign in to Pigeon');
    // No account yet, so no workspace: the footer greets no team.
    expect(sent.html).toContain('You get this email because you asked for a sign-in link.');
  });

  it("greets the sign-in email with the recipient's own workspace name", async () => {
    const { db } = testDbSync;
    const org = buildOrganization({ name: 'Fieldnote Studio' });
    const person = buildUser({ email: 'nell@fieldnote.example' });
    await db.insert(schema.organization).values(org);
    await db.insert(schema.user).values(person);
    await db
      .insert(schema.member)
      .values(buildMember({ organizationId: org.id, userId: person.id }));

    const { auth, email } = createTestAuth();
    const response = await auth.handler(
      post('/api/auth/sign-in/magic-link', {
        email: 'nell@fieldnote.example',
        errorCallbackURL: '/sign-in',
      }),
    );
    expect(response.ok).toBe(true);
    const sent = must(email.outbox[0], 'the sign-in send');
    // Normalize the apostrophe entities the renderer may emit, then pin words.
    const words = sent.html.replace(/&#x27;|&apos;/g, "'");
    expect(words).toContain(
      "Pigeon, the shared support inbox for Fieldnote Studio. You get this email because you're on Fieldnote Studio's team.",
    );
    expect(words).not.toContain('Bird Seed');
  });

  it('treats an unknown address identically — same one email, same copy (no account enumeration)', async () => {
    const { auth, email } = createTestAuth();
    const response = await auth.handler(
      post('/api/auth/sign-in/magic-link', {
        email: 'nobody@stranger.example',
        errorCallbackURL: '/sign-in',
      }),
    );
    expect(response.ok).toBe(true);
    expect(email.outbox).toHaveLength(1);
    expect(must(email.outbox[0], 'the unknown-address send').subject).toBe(
      'Your sign-in link for Pigeon',
    );
    expect(must(email.outbox[0], 'the unknown-address send').from).toBe(PIGEON_SENDER);
  });

  it('signs in once through the emailed link and never a second time (W-3)', async () => {
    const { auth, email } = createTestAuth();
    await auth.handler(
      post('/api/auth/sign-in/magic-link', {
        email: 'wren.castellanos@birdseed.example',
        callbackURL: '/inbox/all',
        errorCallbackURL: '/sign-in',
      }),
    );
    const firstUrl = signInUrlFrom(
      must(email.outbox[0], 'the sign-in send').html,
      must(email.outbox[0], 'the sign-in send').text,
    );

    // Better Auth checks the request's origin; the browser always sends one.
    const first = await auth.handler(
      new Request(new URL(firstUrl), { redirect: 'manual', headers: { origin: BASE_URL } }),
    );
    expect(first.status).toBe(302);
    const landed = new URL(first.headers.get('location') ?? '');
    expect(landed.pathname).toBe('/inbox/all');
    expect(first.headers.get('set-cookie')).toContain('session_token');

    // A second visit to the same link is refused with the error callback.
    const second = await auth.handler(
      new Request(new URL(firstUrl), { redirect: 'manual', headers: { origin: BASE_URL } }),
    );
    expect(second.status).toBe(302);
    const bounced = new URL(second.headers.get('location') ?? '');
    expect(bounced.pathname).toBe('/sign-in');
    expect(bounced.searchParams.get('error')).toBe('INVALID_TOKEN');
  });

  it('gives the link the 15-minute lifetime (W-2)', async () => {
    const { auth, email } = createTestAuth();
    await auth.handler(
      post('/api/auth/sign-in/magic-link', {
        email: 'late@birdseed.example',
        errorCallbackURL: '/sign-in',
      }),
    );
    const sentUrl = signInUrlFrom(
      must(email.outbox[0], 'the TTL send').html,
      must(email.outbox[0], 'the TTL send').text,
    );
    const verifyUrl = new URL(sentUrl);
    const token = verifyUrl.searchParams.get('token');
    if (token === null) throw new Error('The sign-in link carried no token');
    const rows = await testDbSync.db.select().from(schema.verification);
    // The magic-link plugin stores the raw token in the row's identifier
    // ("magic-link:<token>") and the email it belongs to in value.
    const record = rows.find((row) => row.identifier.endsWith(token));
    expect(record).toBeDefined();
    const ttlSeconds = (Number(must(record, 'the verification row').expiresAt) - Date.now()) / 1000;
    expect(ttlSeconds).toBeGreaterThan(SIGN_IN_LINK_TTL_SECONDS - 30);
    expect(ttlSeconds).toBeLessThanOrEqual(SIGN_IN_LINK_TTL_SECONDS);
  });

  it('creates the user with a name derived from the address, never blank (W-60, W-79, T2)', async () => {
    // The client sends no name on a magic-link sign-in; verify used to
    // create the row with `name: ""` and the blank spread to the invitation
    // email, the join page, the member card and the account menu.
    const { auth, email } = createTestAuth();
    await auth.handler(
      post('/api/auth/sign-in/magic-link', {
        email: 'kwame.oyelaran@birdseed.example',
        callbackURL: '/inbox/all',
        errorCallbackURL: '/sign-in',
      }),
    );
    const verifyUrl = new URL(
      signInUrlFrom(
        must(email.outbox[0], 'the name send').html,
        must(email.outbox[0], 'the name send').text,
      ),
    );
    const verified = await auth.handler(
      new Request(verifyUrl, { redirect: 'manual', headers: { origin: BASE_URL } }),
    );
    expect(verified.status).toBe(302);

    const users = await testDbSync.db.select().from(schema.user);
    const created = users.find((row) => row.email === 'kwame.oyelaran@birdseed.example');
    expect(created).toBeDefined();
    expect(must(created, 'the created user').name.trim()).not.toBe('');
    expect(created?.name).toBe('Kwame');
  });
});

describe('Google sign-in (W-4)', () => {
  it('hands back a Google authorize URL asking only identity scopes', async () => {
    const { auth } = createTestAuth(undefined, {
      clientId: 'test-google-client-id',
      clientSecret: 'test-google-client-secret',
    });
    const response = await auth.handler(
      post('/api/auth/sign-in/social', { provider: 'google', callbackURL: '/inbox/all' }),
    );
    expect(response.ok).toBe(true);
    const body = (await response.json()) as { url?: string };
    const authorizeUrl = new URL(body.url ?? '');
    expect(authorizeUrl.origin).toBe('https://accounts.google.com');
    // Better Auth merges its defaults with the configured scopes; the union
    // must stay the minimal identity set — nothing beyond openid, email,
    // profile (W-4).
    expect([...new Set(authorizeUrl.searchParams.get('scope')?.split(' '))].sort()).toEqual([
      'email',
      'openid',
      'profile',
    ]);
  });

  it('refuses Google when the deployment carries no Google credentials', async () => {
    const { auth } = createTestAuth();
    const response = await auth.handler(
      post('/api/auth/sign-in/social', { provider: 'google', callbackURL: '/inbox/all' }),
    );
    expect(response.ok).toBe(false);
  });
});
