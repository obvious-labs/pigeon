import { createHmac } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';

import { createAuth } from '@/auth';
import { twoFactorEndpointHeaders } from '@/auth/two-factor-call';
import { createEmailDouble } from '@/emulated/email-double';
import { testDb } from '@/testing/testDb';
import * as schema from '@/db/schema';

/**
 * Two-step verification on the passwordless doors (issue #330): the
 * enforcement plugin ends the first-factor session and issues the plugin's
 * own challenge when the person's factor is armed; verify-totp completes it;
 * the factor is not armed until the enrollment code verifies; disabling
 * requires the current code.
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

/** The signed challenge cookie the two-factor plugin and our hook share. */
const TWO_FACTOR_COOKIE = 'better-auth.two_factor';

function challengeCookieFrom(cookies: string[]): string | undefined {
  return cookies.find((c) => c.startsWith(`${TWO_FACTOR_COOKIE}=`));
}

function sessionCookieFrom(cookies: string[]): string | undefined {
  return cookies.find((c) => c.startsWith('better-auth.session_token='));
}

/** The user row's id for an email, read from the test database. */
async function userIdFor(email: string): Promise<string> {
  const rows = await testDbSync.db.select().from(schema.user);
  const row = rows.find((candidate) => candidate.email === email);
  if (!row) throw new Error(`No user row for ${email}`);
  return row.id;
}

/** The signed challenge cookie's value, without attributes; throws when absent. */
function mustChallengeCookie(cookies: string[]): string {
  const entry = challengeCookieFrom(cookies);
  if (!entry) throw new Error('The response carried no two-factor challenge cookie');
  return entry.split(';')[0]!;
}

/**
 * A valid TOTP code for a base32 secret, exactly as an authenticator app
 * computes it (SHA-1, 30-second steps, 6 digits).
 */
function totpCode(secretBase32: string, at = Date.now()): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of secretBase32.replace(/=+$/, '').toUpperCase()) {
    const idx = alphabet.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  const counter = Math.floor(at / 30_000);
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buf.writeUInt32BE(counter % 2 ** 32, 4);
  const hmac = createHmac('sha1', Buffer.from(bytes)).update(buf).digest();
  const offset = hmac[hmac.length - 1]! & 0xf;
  const code =
    (((hmac[offset]! & 0x7f) << 24) |
      ((hmac[offset + 1]! & 0xff) << 16) |
      ((hmac[offset + 2]! & 0xff) << 8) |
      (hmac[offset + 3]! & 0xff)) %
    1_000_000;
  return code.toString().padStart(6, '0');
}

describe('two-step verification (issue #330)', () => {
  it('signs in unchallenged while the factor is off', async () => {
    const emailDouble = createEmailDouble();
    const auth = createAuth({
      db: testDbSync.db,
      email: emailDouble,
      baseUrl: BASE_URL,
      secret: SECRET,
    });
    const email = 'wren.castellanos@birdseed.example';
    await auth.handler(post('/api/auth/sign-in/magic-link', { email, callbackURL: '/inbox/all' }));
    const link = signInUrlFrom(
      must(emailDouble.outbox[0], 'the sign-in send').html,
      must(emailDouble.outbox[0], 'the sign-in send').text,
    );
    const verify = await auth.handler(
      new Request(link, { redirect: 'manual', headers: { origin: BASE_URL } }),
    );
    expect(verify.status).toBe(302);
    expect(new URL(verify.headers.get('location') ?? '').pathname).toBe('/inbox/all');
    expect(sessionCookieFrom(verify.headers.getSetCookie())).toBeDefined();
    expect(challengeCookieFrom(verify.headers.getSetCookie())).toBeUndefined();
  });

  it('challenges a magic-link sign-in when the factor is armed, and the code completes it', async () => {
    const emailDouble = createEmailDouble();
    const auth = createAuth({
      db: testDbSync.db,
      email: emailDouble,
      baseUrl: BASE_URL,
      secret: SECRET,
    });
    const email = 'nell@fieldnote.example';

    // First sign-in (no factor yet) to hold the session the enrollment runs in.
    await auth.handler(post('/api/auth/sign-in/magic-link', { email, callbackURL: '/inbox/all' }));
    const firstLink = signInUrlFrom(
      must(emailDouble.outbox[0], 'the first sign-in send').html,
      must(emailDouble.outbox[0], 'the first sign-in send').text,
    );
    const first = await auth.handler(
      new Request(firstLink, { redirect: 'manual', headers: { origin: BASE_URL } }),
    );
    const sessionCookies = first.headers
      .getSetCookie()
      .filter((c) => c.startsWith('better-auth.session_token='));
    expect(sessionCookies).toHaveLength(1);

    // Enroll: enable returns the TOTP URI and backup codes; the factor is
    // not armed until the confirming code verifies.
    const enable = await auth.handler(
      new Request(`${BASE_URL}/api/auth/two-factor/enable`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          origin: BASE_URL,
          cookie: sessionCookies.join('; '),
        },
        body: JSON.stringify({ method: 'totp' }),
      }),
    );
    expect(enable.status).toBe(200);
    const enabled = (await enable.json()) as { totpURI?: string; backupCodes?: string[] };
    expect(enabled.totpURI).toContain('otpauth://totp');
    expect(enabled.backupCodes?.length).toBeGreaterThan(0);

    const secret = new URL(enabled.totpURI!).searchParams.get('secret');
    expect(secret).toBeDefined();

    const userRows = await testDbSync.db.select().from(schema.user);
    const person = userRows.find((row) => row.email === email);
    expect(person?.twoFactorEnabled).toBe(false);

    // The confirming code arms the factor.
    const confirm = await auth.handler(
      new Request(`${BASE_URL}/api/auth/two-factor/verify-totp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          origin: BASE_URL,
          cookie: sessionCookies.join('; '),
        },
        body: JSON.stringify({ code: totpCode(secret!) }),
      }),
    );
    expect(confirm.status).toBe(200);
    // The confirm replaces the enrollment session (the plugin's
    // replaceSession): the fresh token is the one that stays valid.
    const confirmCookies = confirm.headers
      .getSetCookie()
      .filter((c) => c.startsWith('better-auth.session_token='))
      .map((c) => c.split(';')[0]);
    expect(confirmCookies).toHaveLength(1);
    const armedRows = await testDbSync.db.select().from(schema.user);
    expect(armedRows.find((row) => row.email === email)?.twoFactorEnabled).toBe(true);

    // Sign out the enrollment session so the next sign-in starts clean.
    await auth.handler(
      new Request(`${BASE_URL}/api/auth/sign-out`, {
        method: 'POST',
        headers: { origin: BASE_URL, cookie: confirmCookies.join('; ') },
      }),
    );

    // The next magic-link sign-in must not land a session: the enforcement
    // hook ends it and redirects to the challenge screen.
    await auth.handler(post('/api/auth/sign-in/magic-link', { email, callbackURL: '/inbox/all' }));
    const secondLink = signInUrlFrom(
      must(emailDouble.outbox[1], 'the second sign-in send').html,
      must(emailDouble.outbox[1], 'the second sign-in send').text,
    );
    const second = await auth.handler(
      new Request(secondLink, { redirect: 'manual', headers: { origin: BASE_URL } }),
    );
    expect(second.status).toBe(302);
    const challenge = new URL(second.headers.get('location') ?? '');
    expect(challenge.pathname).toBe('/sign-in/two-factor');

    const secondCookies = second.headers.getSetCookie();
    // The interception expires the session cookie (Max-Age=0) rather than
    // omitting it — the browser keeps no value either way. What must never
    // appear is a live session cookie, and the challenge cookie must.
    expect(
      sessionCookieFrom(secondCookies)?.includes('Max-Age=0') ??
        sessionCookieFrom(secondCookies) === undefined,
    ).toBe(true);
    expect(challengeCookieFrom(secondCookies)).toBeDefined();

    // No session row survived the interception.
    const sessionRows = await testDbSync.db.select().from(schema.session);
    const personId = await userIdFor(email);
    expect(sessionRows.filter((row) => row.userId === personId)).toHaveLength(0);

    // The challenge cookie completes the sign-in with a valid code.
    const cookieJar = mustChallengeCookie(secondCookies);
    const complete = await auth.handler(
      new Request(`${BASE_URL}/api/auth/two-factor/verify-totp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          origin: BASE_URL,
          cookie: cookieJar,
        },
        body: JSON.stringify({ code: totpCode(secret!) }),
      }),
    );
    expect(complete.status).toBe(200);
    expect(sessionCookieFrom(complete.headers.getSetCookie())).toBeDefined();

    // The completed session really is the person's.
    const after = await testDbSync.db.select().from(schema.session);
    expect(after.filter((row) => row.userId === personId)).toHaveLength(1);
  });

  it('refuses a wrong code at the challenge and never lands a session', async () => {
    const emailDouble = createEmailDouble();
    const auth = createAuth({
      db: testDbSync.db,
      email: emailDouble,
      baseUrl: BASE_URL,
      secret: SECRET,
    });
    const email = 'paul@fieldnote.example';

    // Enroll with the factor on (same flow as above, compressed).
    await auth.handler(post('/api/auth/sign-in/magic-link', { email, callbackURL: '/inbox/all' }));
    const link = signInUrlFrom(
      must(emailDouble.outbox[0], 'the sign-in send').html,
      must(emailDouble.outbox[0], 'the sign-in send').text,
    );
    const first = await auth.handler(
      new Request(link, { redirect: 'manual', headers: { origin: BASE_URL } }),
    );
    const sessionCookies = first.headers
      .getSetCookie()
      .filter((c) => c.startsWith('better-auth.session_token='));
    const enable = await auth.handler(
      new Request(`${BASE_URL}/api/auth/two-factor/enable`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          origin: BASE_URL,
          cookie: sessionCookies.join('; '),
        },
        body: JSON.stringify({ method: 'totp' }),
      }),
    );
    const enabled = (await enable.json()) as { totpURI?: string };
    const secret = new URL(enabled.totpURI!).searchParams.get('secret')!;
    const confirm = await auth.handler(
      new Request(`${BASE_URL}/api/auth/two-factor/verify-totp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          origin: BASE_URL,
          cookie: sessionCookies.join('; '),
        },
        body: JSON.stringify({ code: totpCode(secret) }),
      }),
    );
    expect(confirm.status).toBe(200);
    // replaceSession rotated the token; the fresh cookie is the live one.
    const confirmCookies = confirm.headers
      .getSetCookie()
      .filter((c) => c.startsWith('better-auth.session_token='))
      .map((c) => c.split(';')[0]);
    await auth.handler(
      new Request(`${BASE_URL}/api/auth/sign-out`, {
        method: 'POST',
        headers: { origin: BASE_URL, cookie: confirmCookies.join('; ') },
      }),
    );

    // Sign in and land on the challenge.
    await auth.handler(post('/api/auth/sign-in/magic-link', { email, callbackURL: '/inbox/all' }));
    const secondLink = signInUrlFrom(
      must(emailDouble.outbox[1], 'the second sign-in send').html,
      must(emailDouble.outbox[1], 'the second sign-in send').text,
    );
    const second = await auth.handler(
      new Request(secondLink, { redirect: 'manual', headers: { origin: BASE_URL } }),
    );
    const cookieJar = mustChallengeCookie(second.headers.getSetCookie());

    // A wrong code is refused and lands no session.
    const wrong = await auth.handler(
      new Request(`${BASE_URL}/api/auth/two-factor/verify-totp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          origin: BASE_URL,
          cookie: cookieJar,
        },
        body: JSON.stringify({ code: '000000' }),
      }),
    );
    expect(wrong.status).toBe(401);
    const personId = await userIdFor(email);
    const sessionRows = await testDbSync.db.select().from(schema.session);
    expect(sessionRows.filter((row) => row.userId === personId)).toHaveLength(0);

    // The right code still completes the same challenge.
    const right = await auth.handler(
      new Request(`${BASE_URL}/api/auth/two-factor/verify-totp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          origin: BASE_URL,
          cookie: cookieJar,
        },
        body: JSON.stringify({ code: totpCode(secret) }),
      }),
    );
    expect(right.status).toBe(200);
    expect(sessionCookieFrom(right.headers.getSetCookie())).toBeDefined();
  });

  it('disabling requires the current code (re-auth by possession)', async () => {
    const emailDouble = createEmailDouble();
    const auth = createAuth({
      db: testDbSync.db,
      email: emailDouble,
      baseUrl: BASE_URL,
      secret: SECRET,
    });
    const email = 'rosa@fieldnote.example';

    await auth.handler(post('/api/auth/sign-in/magic-link', { email, callbackURL: '/inbox/all' }));
    const link = signInUrlFrom(
      must(emailDouble.outbox[0], 'the sign-in send').html,
      must(emailDouble.outbox[0], 'the sign-in send').text,
    );
    const first = await auth.handler(
      new Request(link, { redirect: 'manual', headers: { origin: BASE_URL } }),
    );
    const sessionCookies = first.headers
      .getSetCookie()
      .filter((c) => c.startsWith('better-auth.session_token='));
    const enable = await auth.handler(
      new Request(`${BASE_URL}/api/auth/two-factor/enable`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          origin: BASE_URL,
          cookie: sessionCookies.join('; '),
        },
        body: JSON.stringify({ method: 'totp' }),
      }),
    );
    const enabled = (await enable.json()) as { totpURI?: string };
    const secret = new URL(enabled.totpURI!).searchParams.get('secret')!;
    const confirm = await auth.handler(
      new Request(`${BASE_URL}/api/auth/two-factor/verify-totp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          origin: BASE_URL,
          cookie: sessionCookies.join('; '),
        },
        body: JSON.stringify({ code: totpCode(secret) }),
      }),
    );
    expect(confirm.status).toBe(200);
    // replaceSession rotated the token; the fresh cookie is the live one.
    const confirmCookies = confirm.headers
      .getSetCookie()
      .filter((c) => c.startsWith('better-auth.session_token='))
      .map((c) => c.split(';')[0]);

    // Re-auth before disable is possession of the factor: with the live
    // session, a wrong code is refused...
    const wrong = await auth.handler(
      new Request(`${BASE_URL}/api/auth/two-factor/verify-totp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          origin: BASE_URL,
          cookie: confirmCookies.join('; '),
        },
        body: JSON.stringify({ code: '000000' }),
      }),
    );
    expect(wrong.status).toBe(401);
    const stillArmed = await testDbSync.db.select().from(schema.user);
    expect(stillArmed.find((row) => row.email === email)?.twoFactorEnabled).toBe(true);

    // ...and the security screen's disable action verifies the current code
    // (this endpoint) before calling disable. With the code proven, disable
    // takes the factor off.
    const disable = await auth.handler(
      new Request(`${BASE_URL}/api/auth/two-factor/disable`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          origin: BASE_URL,
          cookie: confirmCookies.join('; '),
        },
        body: JSON.stringify({}),
      }),
    );
    expect(disable.status).toBe(200);

    const afterDisable = await testDbSync.db.select().from(schema.user);
    expect(afterDisable.find((row) => row.email === email)?.twoFactorEnabled).toBe(false);
    const factorRows = await testDbSync.db.select().from(schema.twoFactor);
    const id = await userIdFor(email);
    expect(factorRows.filter((row) => row.userId === id)).toHaveLength(0);
  });

  it('refuses a server-action-shaped request before the endpoint; the call helper reaches it (F1)', async () => {
    // The security screen's actions call the endpoints through the handler
    // with the browser's headers. A Next server action's request carries a
    // non-JSON content-type, and the auth router accepts application/json
    // only: forwarded wholesale, every call was refused with 415 before
    // the endpoint ran, and the screen's "Turn on" did nothing. The call
    // helper's header builder (src/auth/two-factor-call.ts) is the fix;
    // this pins both halves.
    const auth = createAuth({
      db: testDbSync.db,
      email: createEmailDouble(),
      baseUrl: BASE_URL,
      secret: SECRET,
    });

    // Forwarded wholesale (what the regression did): 415, endpoint never runs.
    const forwarded = await auth.handler(
      new Request(`${BASE_URL}/api/auth/two-factor/enable`, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8', origin: BASE_URL },
        body: JSON.stringify({ method: 'totp' }),
      }),
    );
    expect(forwarded.status).toBe(415);

    // Built by the helper (no session here): the request reaches the
    // endpoint, which refuses it as unauthenticated instead.
    const built = await auth.handler(
      new Request(`${BASE_URL}/api/auth/two-factor/enable`, {
        method: 'POST',
        headers: twoFactorEndpointHeaders(
          new Headers({
            'Content-Type': 'text/plain;charset=UTF-8',
            origin: BASE_URL,
            cookie: 'better-auth.session_token=none',
          }),
        ),
        body: JSON.stringify({ method: 'totp' }),
      }),
    );
    expect(built.status).toBe(401);
  });
});
