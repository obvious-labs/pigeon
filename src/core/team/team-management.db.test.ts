import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { and, eq } from 'drizzle-orm';

import {
  acceptInvitation,
  deleteInvitation,
  NOT_A_ROLE,
  removeMember,
  resolveInvitedRole,
  sendInvitation,
  TEAM_ROLES,
  updateMemberRole,
} from './service';
import { account, invitation, member, organization, session, user } from '@/db/schema';
import { buildMember, buildOrganization, buildUser } from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import type { TestDb } from '@/testing/testDb';
import { createBillingDouble } from '@/emulated/billing-double';
import type { BillingDouble } from '@/emulated/billing-double';
import { createEmailDouble } from '@/emulated/email-double';
import type { EmailDouble } from '@/emulated/email-double';

/**
 * The team-management service over PGlite (OD-19): removal with the
 * session sweep, the last-owner guard, the self-removal rule, invitation
 * revocation, and the invited role (decision 0030) riding the invitation
 * into the member row on acceptance.
 */
describe('team management (OD-19, WP1)', () => {
  let db: TestDb;
  let email: EmailDouble;
  let billing: BillingDouble;

  beforeAll(async () => {
    db = await testDb();
    email = createEmailDouble();
    billing = createBillingDouble();
  });

  afterAll(async () => {
    await db.client.close();
  });

  /** One workspace, one owner, one member, each with a live session. */
  async function seedWorkspace() {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const owner = await db.db.insert(user).values(buildUser()).returning();
    const teammate = await db.db.insert(user).values(buildUser()).returning();
    await db.db.insert(member).values([
      buildMember({ organizationId: org[0]!.id, userId: owner[0]!.id, role: 'owner' }),
      buildMember({
        organizationId: org[0]!.id,
        userId: teammate[0]!.id,
        role: 'member',
      }),
    ]);
    const memberRows = await db.db
      .select()
      .from(member)
      .where(eq(member.organizationId, org[0]!.id));
    const ownerMember = memberRows.find((row) => row.role === 'owner')!;
    const teammateMember = memberRows.find((row) => row.role === 'member')!;
    return { org: org[0]!, owner: owner[0]!, teammate: teammate[0]!, ownerMember, teammateMember };
  }

  async function insertSession(userId: string, token: string) {
    await db.db.insert(session).values({
      id: `session-${token}`,
      userId,
      token,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });
  }

  /**
   * A one-owner workspace for the invite-acceptance tests: the accept
   * re-checks the seat cap on the workspace's actual subscription row
   * (absent here, so Fledgling's 2-seat cap applies) — two seeded members
   * would refuse the join before the invited role could be proven.
   */
  async function seedSoloWorkspace() {
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    const owner = await db.db.insert(user).values(buildUser()).returning();
    await db.db
      .insert(member)
      .values(buildMember({ organizationId: org[0]!.id, userId: owner[0]!.id, role: 'owner' }));
    return { org: org[0]!, owner: owner[0]! };
  }

  it('removing a member deletes their member row and sweeps every session (A1)', async () => {
    const { org, teammate, teammateMember } = await seedWorkspace();
    await insertSession(teammate.id, 'token-a');
    await insertSession(teammate.id, 'token-b');

    const result = await removeMember(db.db, {
      organizationId: org.id,
      memberId: teammateMember.id,
    });
    expect(result).toEqual({ ok: true });

    const left = await db.db.select().from(member).where(eq(member.organizationId, org.id));
    expect(left).toHaveLength(1);
    // The sweep: db-read sessions mean a deleted row is a signed-out
    // browser on the person's very next request.
    const sessions = await db.db.select().from(session).where(eq(session.userId, teammate.id));
    expect(sessions).toHaveLength(0);
    // Identity is not membership: the user row stays.
    const users = await db.db.select().from(user).where(eq(user.id, teammate.id));
    expect(users).toHaveLength(1);
  });

  it('removing or demoting the last owner is refused (A5)', async () => {
    const { org, ownerMember, teammateMember } = await seedWorkspace();
    // Demote the member out of the way, then only the owner remains.
    await updateMemberRole(db.db, {
      organizationId: org.id,
      memberId: teammateMember.id,
      role: 'member',
    });

    const removed = await removeMember(db.db, {
      organizationId: org.id,
      memberId: ownerMember.id,
    });
    expect(removed).toEqual({ ok: false, code: 'last_owner' });
    const stillThere = await db.db.select().from(member).where(eq(member.id, ownerMember.id));
    expect(stillThere).toHaveLength(1);

    const demoted = await updateMemberRole(db.db, {
      organizationId: org.id,
      memberId: ownerMember.id,
      role: 'member',
    });
    expect(demoted).toEqual({ ok: false, code: 'last_owner' });
    const stillOwner = await db.db.select().from(member).where(eq(member.id, ownerMember.id));
    expect(stillOwner[0]?.role).toBe('owner');
  });

  it('an owner may remove or demote themselves only when another owner exists (A6)', async () => {
    const { org, owner, ownerMember, teammateMember } = await seedWorkspace();
    // Promote the teammate: two owners now.
    await updateMemberRole(db.db, {
      organizationId: org.id,
      memberId: teammateMember.id,
      role: 'owner',
    });
    // Self-removal: the owner removes their own row while a second owner holds.
    const removedSelf = await removeMember(db.db, {
      organizationId: org.id,
      memberId: ownerMember.id,
    });
    expect(removedSelf).toEqual({ ok: true });
    const ownerGone = await db.db.select().from(member).where(eq(member.userId, owner.id));
    expect(ownerGone).toHaveLength(0);

    // A sole owner removing themselves: refused. Seed a fresh workspace.
    const fresh = await db.db.insert(organization).values(buildOrganization()).returning();
    const solo = await db.db.insert(user).values(buildUser()).returning();
    const soloMember = await db.db
      .insert(member)
      .values(buildMember({ organizationId: fresh[0]!.id, userId: solo[0]!.id, role: 'owner' }))
      .returning();
    const refused = await removeMember(db.db, {
      organizationId: fresh[0]!.id,
      memberId: soloMember[0]!.id,
    });
    expect(refused).toEqual({ ok: false, code: 'last_owner' });
    // And a sole owner's self-demotion is the same refusal.
    const demoteRefused = await updateMemberRole(db.db, {
      organizationId: fresh[0]!.id,
      memberId: soloMember[0]!.id,
      role: 'member',
    });
    expect(demoteRefused).toEqual({ ok: false, code: 'last_owner' });
  });

  it('changes a role both ways and refuses an unknown role or member (A2)', async () => {
    const { org, teammateMember } = await seedWorkspace();
    const promoted = await updateMemberRole(db.db, {
      organizationId: org.id,
      memberId: teammateMember.id,
      role: 'owner',
    });
    expect(promoted).toEqual({ ok: true });
    const rows = await db.db.select().from(member).where(eq(member.id, teammateMember.id));
    expect(rows[0]?.role).toBe('owner');

    const demoted = await updateMemberRole(db.db, {
      organizationId: org.id,
      memberId: teammateMember.id,
      role: 'member',
    });
    expect(demoted).toEqual({ ok: true });

    const badRole = await updateMemberRole(db.db, {
      organizationId: org.id,
      memberId: teammateMember.id,
      role: 'admin',
    });
    expect(badRole).toEqual({ ok: false, code: 'not_a_role' });
    const ghost = await updateMemberRole(db.db, {
      organizationId: org.id,
      memberId: 'no-such-member',
      role: 'owner',
    });
    expect(ghost).toEqual({ ok: false, code: 'not_a_member' });
  });

  it('revoking a pending invitation deletes it so the accept link dies (A3)', async () => {
    const { org, owner } = await seedWorkspace();
    const sent = await sendInvitation(db.db, email, {
      organizationId: org.id,
      inviterUserId: owner.id,
      inviterName: owner.name,
      inviterRole: 'Head of customers',
      workspaceName: org.name,
      plan: 'flock',
      address: 'revoke-me@birdseed.example',
    });
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;

    const revoked = await deleteInvitation(db.db, {
      organizationId: org.id,
      invitationId: sent.invitation.id,
    });
    expect(revoked).toBe(true);
    const gone = await db.db.select().from(invitation).where(eq(invitation.id, sent.invitation.id));
    expect(gone).toHaveLength(0);

    // An accepted invitation's record survives a revoke attempt, and so
    // does another workspace's row.
    const accepted = await sendInvitation(db.db, email, {
      organizationId: org.id,
      inviterUserId: owner.id,
      inviterName: owner.name,
      inviterRole: 'Head of customers',
      workspaceName: org.name,
      plan: 'flock',
      address: 'keep-me@birdseed.example',
    });
    expect(accepted.ok).toBe(true);
    if (!accepted.ok) return;
    await db.db
      .update(invitation)
      .set({ status: 'accepted' })
      .where(eq(invitation.id, accepted.invitation.id));
    const revokedAccepted = await deleteInvitation(db.db, {
      organizationId: org.id,
      invitationId: accepted.invitation.id,
    });
    expect(revokedAccepted).toBe(false);
    const kept = await db.db
      .select()
      .from(invitation)
      .where(eq(invitation.id, accepted.invitation.id));
    expect(kept).toHaveLength(1);
  });

  it('an invitation sent as owner accepts into an owner member row (A4, decision 0030)', async () => {
    const { org, owner } = await seedSoloWorkspace();
    const inviteeEmail = 'boss@birdseed.example';
    await db.db.insert(user).values(buildUser({ email: inviteeEmail }));

    const sent = await sendInvitation(db.db, email, {
      organizationId: org.id,
      inviterUserId: owner.id,
      inviterName: owner.name,
      inviterRole: 'Head of customers',
      workspaceName: org.name,
      // The seed workspace already holds two members, so a Fledgling
      // invite would be refused on the seat cap — the invite runs on Flock.
      plan: 'flock',
      address: inviteeEmail,
      role: 'owner',
    });
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;
    // The invited role rides the row.
    expect(sent.invitation.role).toBe('owner');

    const joined = await acceptInvitation(db.db, billing, {
      invitationId: sent.invitation.id,
      actingEmail: inviteeEmail,
    });
    expect(joined.ok).toBe(true);
    const invitedUser = await db.db.select().from(user).where(eq(user.email, inviteeEmail));
    const rows = await db.db
      .select()
      .from(member)
      .where(and(eq(member.organizationId, org.id), eq(member.userId, invitedUser[0]!.id)));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.role).toBe('owner');
  });

  it('an invitation without a role accepts as a member (the nullable default)', async () => {
    const { org, owner } = await seedSoloWorkspace();
    const inviteeEmail = 'plain@birdseed.example';
    await db.db.insert(user).values(buildUser({ email: inviteeEmail }));
    const sent = await sendInvitation(db.db, email, {
      organizationId: org.id,
      inviterUserId: owner.id,
      inviterName: owner.name,
      inviterRole: 'Head of customers',
      workspaceName: org.name,
      plan: 'flock',
      address: inviteeEmail,
    });
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;
    expect(sent.invitation.role).toBe('member');
    const joined = await acceptInvitation(db.db, billing, {
      invitationId: sent.invitation.id,
      actingEmail: inviteeEmail,
    });
    expect(joined.ok).toBe(true);
    const invitedUser = await db.db.select().from(user).where(eq(user.email, inviteeEmail));
    const rows = await db.db
      .select()
      .from(member)
      .where(and(eq(member.organizationId, org.id), eq(member.userId, invitedUser[0]!.id)));
    expect(rows[0]?.role).toBe('member');
  });

  it('an account row survives removal while the sessions do not', async () => {
    const { org, teammate, teammateMember } = await seedWorkspace();
    await db.db.insert(account).values({
      id: 'acct-1',
      userId: teammate.id,
      providerId: 'credential',
      accountId: teammate.id,
    });
    await insertSession(teammate.id, 'token-c');
    await removeMember(db.db, {
      organizationId: org.id,
      memberId: teammateMember.id,
    });
    const accounts = await db.db.select().from(account).where(eq(account.userId, teammate.id));
    expect(accounts).toHaveLength(1);
    const sessions = await db.db.select().from(session).where(eq(session.userId, teammate.id));
    expect(sessions).toHaveLength(0);
  });

  it('the invited role set is exactly member/owner and unknown spellings default to member', () => {
    // The whole set (decision 0030): anything else is not a role the
    // codebase compares against.
    expect(TEAM_ROLES).toEqual(['member', 'owner']);
    const roles: (string | null | undefined)[] = [
      'member',
      'owner',
      'admin',
      '',
      'Owner',
      null,
      undefined,
    ];
    expect(roles.map((role) => resolveInvitedRole(role))).toEqual([
      'member',
      'owner',
      'member',
      'member',
      'member',
      'member',
      'member',
    ]);
    // The refusal words the sendInviteAction form draws for an out-of-set role.
    expect(NOT_A_ROLE).toBe('Choose a role for this invitation: member or owner.');
  });

  it('sendInvitation refuses a role outside the set before any email goes out', async () => {
    // The email double is shared across this file's tests; the assertion
    // below counts NEW outbox entries, so the baseline is read first.
    const outboxBefore = email.outbox.length;
    const { org, owner } = await seedSoloWorkspace();
    const sent = await sendInvitation(db.db, email, {
      organizationId: org.id,
      inviterUserId: owner.id,
      inviterName: owner.name,
      inviterRole: 'Head of customers',
      workspaceName: org.name,
      plan: 'flock',
      address: 'ghost-role@birdseed.example',
      role: 'admin',
    });
    expect(sent).toEqual({
      ok: false,
      code: 'not_a_role',
      message: NOT_A_ROLE,
    });
    // Nothing leaked: no invitation row for this workspace, and no
    // NEW outbox entry beyond the baseline.
    const rows = await db.db.select().from(invitation).where(eq(invitation.organizationId, org.id));
    expect(rows).toHaveLength(0);
    expect(email.outbox).toHaveLength(outboxBefore);
  });
});
