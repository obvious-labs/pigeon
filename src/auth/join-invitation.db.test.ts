/**
 * The invitation join, end to end against the real wiring (first-pass red
 * team audit, finding 1): the service's acceptance plus a real Better Auth
 * instance over PGlite with the emulated email connector — the same
 * construction the deployed app runs. The pre-fix signed-out action minted
 * a session for the invited address from the invitation id alone — an
 * account takeover. These tests pin the corrected flow: the invitation id
 * can only ever spend an email; the emailed sign-in link is the only proof
 * of the address, and only its click signs anyone in.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';

import { createAuth, SIGN_IN_LINK_TTL_SECONDS } from '@/auth';
import { acceptInvitation, sendInvitation } from '@/core/team/service';
import { member, organization, session, user, verification } from '@/db/schema';
import { getInvitationDetail } from '@/data-access/team';
import { buildMember, buildOrganization, buildUser } from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import { createBillingDouble } from '@/emulated/billing-double';
import { createEmailDouble } from '@/emulated/email-double';
import type { EmailDouble } from '@/emulated/email-double';

const BASE_URL = 'http://localhost:3000';
const SECRET = 'test-secret-for-pigeon-auth-000000000000';
const VICTIM = 'owner@victim.example';
const ATTACKER = 'attacker@evil.example';

let testDbSync: Awaited<ReturnType<typeof testDb>>;
let email: EmailDouble;
let auth: ReturnType<typeof createAuth>;

beforeAll(async () => {
  testDbSync = await testDb();
  email = createEmailDouble();
  auth = createAuth({ db: testDbSync.db, email, baseUrl: BASE_URL, secret: SECRET });
});

function post(path: string, body: unknown): Request {
  return new Request(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', origin: BASE_URL },
    body: JSON.stringify(body),
  });
}

/** The sign-in URL inside the email's text part (the template links it). */
function signInUrlFrom(sent: { html: string; text: string }): string {
  const match =
    /\(?(https?:\/\/[^\s)"']+)/.exec(sent.text) ?? /\(?(https?:\/\/[^\s)"']+)/.exec(sent.html);
  if (!match || match[1] === undefined) throw new Error('The sign-in email carried no link');
  return match[1];
}

/**
 * A workspace with an owner — the inviter's seat. `name` distinguishes the
 * attacker's fresh workspace from the victim's in the workspace-resolution
 * test.
 */
async function seedWorkspace(name: string) {
  const { db } = testDbSync;
  const org = await db.insert(organization).values(buildOrganization({ name })).returning();
  const inviter = await db.insert(user).values(buildUser()).returning();
  await db
    .insert(member)
    .values(buildMember({ organizationId: org[0]!.id, userId: inviter[0]!.id }));
  return { org: org[0]!, inviter: inviter[0]! };
}

/** The inviter's own send — the audit's attack setup, through the service. */
async function invite(organizationId: string, inviterUserId: string, address: string) {
  const result = await sendInvitation(testDbSync.db, email, {
    organizationId,
    inviterUserId,
    inviterName: 'Attacker',
    inviterRole: 'Owner',
    workspaceName: 'Attacker Co',
    plan: 'fledgling',
    address,
  });
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error('the invite send failed');
  return result.invitation;
}

describe('invitation join end to end (audit finding 1)', () => {
  it('a signed-out accept on the id alone sends an email and creates no session, no user, no member (a)', async () => {
    const { db } = testDbSync;
    const { org, inviter } = await seedWorkspace('Attacker Co');
    const invitation = await invite(org.id, inviter.id, VICTIM);

    // What the fixed action now does with the id (the action edge pins the
    // exact request shape): ask the real sign-in endpoint for the email.
    const requested = await auth.handler(
      post('/api/auth/sign-in/magic-link', {
        email: VICTIM,
        callbackURL: `/join/${invitation.id}`,
        errorCallbackURL: `/join/${invitation.id}`,
      }),
    );
    expect(requested.ok).toBe(true);

    // Exactly one new email — the sign-in link to the invited address.
    const signIns = email.outbox.filter(
      (sent) => sent.to === VICTIM && sent.subject.startsWith('Your sign-in link'),
    );
    expect(signIns).toHaveLength(1);

    // The verification row is the 15-minute single-use sign-in link —
    // never the seven-day bearer session the pre-fix action granted.
    const rows = await db.select().from(verification);
    const record = rows.find((row) => row.value.includes(VICTIM));
    expect(record).toBeDefined();
    const ttlSeconds = (Number(record!.expiresAt) - Date.now()) / 1000;
    expect(ttlSeconds).toBeGreaterThan(SIGN_IN_LINK_TTL_SECONDS - 30);
    expect(ttlSeconds).toBeLessThanOrEqual(SIGN_IN_LINK_TTL_SECONDS);

    // No session, no user row, no member row: the id bought an email, and
    // nothing else. (The pre-fix action had already minted the session.)
    expect(await db.select().from(session)).toHaveLength(0);
    expect(await db.select().from(user).where(eq(user.email, VICTIM))).toHaveLength(0);
    expect(await db.select().from(member)).toHaveLength(1); // the inviter's

    // The invitation is untouched — still pending for the real recipient.
    const detail = await getInvitationDetail(db, invitation.id);
    expect(detail?.invitation.status).toBe('pending');
  });

  it('the emailed link signs the recipient in and the acceptance follows the session (b)', async () => {
    const { db } = testDbSync;
    const { org, inviter } = await seedWorkspace('Attacker Co');
    const invitation = await invite(org.id, inviter.id, VICTIM);

    // The action's request — the id spends an email.
    await auth.handler(
      post('/api/auth/sign-in/magic-link', {
        email: VICTIM,
        callbackURL: `/join/${invitation.id}`,
        errorCallbackURL: `/join/${invitation.id}`,
      }),
    );

    // The legitimate recipient clicks the emailed link: a real verify
    // against the same instance the deployed app runs.
    const signIns = email.outbox.filter(
      (sent) => sent.to === VICTIM && sent.subject.startsWith('Your sign-in link'),
    );
    const verify = await auth.handler(
      new Request(new URL(signInUrlFrom(signIns[signIns.length - 1]!)), {
        redirect: 'manual',
        headers: { origin: BASE_URL },
      }),
    );
    expect(verify.status).toBe(302);
    // The verify lands on the invitation link, carrying the session cookie —
    // the only place a session ever comes from now.
    expect(new URL(verify.headers.get('location') ?? '').pathname).toBe(`/join/${invitation.id}`);
    expect(verify.headers.get('set-cookie')).toContain('session_token');

    // The session resolves to the invited address; the acceptance runs
    // against it (the acceptInvitationAction edge) and joins the invite's
    // workspace — the invitation's own, never the session's.
    const accepted = await acceptInvitation(db, createBillingDouble(), {
      invitationId: invitation.id,
      actingEmail: VICTIM,
    });
    expect(accepted.ok).toBe(true);

    const roster = await db.select().from(member).where(eq(member.organizationId, org.id));
    expect(roster).toHaveLength(2);
    const invitee = await db.select().from(user).where(eq(user.email, VICTIM));
    expect(invitee).toHaveLength(1);
    expect(roster.some((row) => row.userId === invitee[0]?.id)).toBe(true);
  });

  it('a signed-in accept whose session email does not match the invitation is refused (c)', async () => {
    const { db } = testDbSync;
    const { org, inviter } = await seedWorkspace('Victim Co');
    const invitation = await invite(org.id, inviter.id, VICTIM);

    const result = await acceptInvitation(db, createBillingDouble(), {
      invitationId: invitation.id,
      actingEmail: ATTACKER,
    });
    expect(result).toMatchObject({ ok: false, outcome: 'email_mismatch' });

    // Nothing moved: still pending, still no member, no user for the attacker.
    const detail = await getInvitationDetail(db, invitation.id);
    expect(detail?.invitation.status).toBe('pending');
    expect(await db.select().from(member).where(eq(member.organizationId, org.id))).toHaveLength(1);
    expect(await db.select().from(user).where(eq(user.email, ATTACKER))).toHaveLength(0);
  });
});
