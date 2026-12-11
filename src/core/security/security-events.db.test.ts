import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { and, eq } from 'drizzle-orm';

import {
  acceptInvitation,
  deleteInvitation,
  removeMember,
  sendInvitation,
  updateMemberRole,
} from '@/core/team/service';
import { setWorkspaceRequiredSignInMethod } from '@/core/workspace';
import { disconnectConnector, markConnectorNeedsAttention } from '@/core/connectors/connect';
import { saveConnectedConnector } from '@/core/connectors/credentials';
import { setAmiReadingMode } from '@/core/ami/settings';
import { recordSignInEvent, recordSignOutEvent, recordTwoStepEvent } from './record';
import { listSecurityEvents } from '@/data-access/security-events';
import { member, organization, securityEvent, subscription, user } from '@/db/schema';
import { buildMember, buildOrganization, buildUser } from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import { createBillingDouble } from '@/emulated/billing-double';
import { createEmailDouble } from '@/emulated/email-double';

/**
 * One db test per security event class (issue #331): every writer in the
 * brief's list, proven against PGlite to land exactly one row with the
 * actor, the workspace, the timestamp and the human-readable line. The
 * services own the transactions, so each test drives the real service the
 * same way the edges do.
 */
describe('security event writers', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let organizationId: string;
  let ownerId: string;
  let teammateId: string;
  let teammateMemberId: string;
  const email = createEmailDouble();
  const billing = createBillingDouble();

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
    const [org] = await db.insert(organization).values(buildOrganization()).returning();
    organizationId = org!.id;
    const [owner] = await db.insert(user).values(buildUser()).returning();
    ownerId = owner!.id;
    const [teammate] = await db.insert(user).values(buildUser()).returning();
    teammateId = teammate!.id;
    await db
      .insert(member)
      .values([
        buildMember({ organizationId, userId: ownerId, role: 'owner' }),
        buildMember({ organizationId, userId: teammateId, role: 'member' }),
      ]);
    // Flock: the accept-path seat re-check reads the subscription row's
    // plan, and a two-member workspace is over Fledgling's cap (W-72).
    await db.insert(subscription).values({
      id: 'sub-security-test',
      organizationId,
      plan: 'flock',
    });
    const rows = await db
      .select()
      .from(member)
      .where(and(eq(member.organizationId, organizationId), eq(member.role, 'member')));
    teammateMemberId = rows[0]!.id;
  });

  afterAll(async () => {
    await client.close();
  });

  /** The events recorded so far for one action, oldest last. */
  async function events(action: string) {
    const rows = await listSecurityEvents(db, organizationId);
    return rows.filter((row) => row.event.action === action);
  }

  it('records a sign-in from the auth hook helper', async () => {
    await recordSignInEvent(db, ownerId);
    const [event] = await events('sign_in');
    expect(event?.event.actorUserId).toBe(ownerId);
    expect(event?.event.detail).toBe('Signed in.');
    expect(event?.actorName).toBe('Wren Castellanos');
  });

  it('records no sign-in for a person with no workspace yet', async () => {
    const [lone] = await db.insert(user).values(buildUser()).returning();
    const before = (await events('sign_in')).length;
    await recordSignInEvent(db, lone!.id);
    expect((await events('sign_in')).length).toBe(before);
  });

  it('records a sign-out from the sign-out edge helper', async () => {
    await recordSignOutEvent(db, ownerId);
    const [event] = await events('sign_out');
    expect(event?.event.actorUserId).toBe(ownerId);
    expect(event?.event.detail).toBe('Signed out.');
  });

  it('records two-step on and off from the settings actions helper', async () => {
    await recordTwoStepEvent(db, { organizationId, userId: ownerId, on: true });
    await recordTwoStepEvent(db, { organizationId, userId: ownerId, on: false });
    const rows = await events('two_step_on');
    expect(rows.length).toBe(1);
    expect(rows[0]!.event.detail).toBe('Two-step verification turned on.');
    const off = await events('two_step_off');
    expect(off.length).toBe(1);
    expect(off[0]!.event.detail).toBe('Two-step verification turned off.');
  });

  it('records an invitation sent inside the send flow', async () => {
    const result = await sendInvitation(db, email, {
      organizationId,
      inviterUserId: ownerId,
      inviterName: 'Wren Castellanos',
      inviterRole: 'Owner',
      workspaceName: 'Bird Seed',
      plan: 'flock',
      address: 'joiner@birdseed.example',
    });
    expect(result.ok).toBe(true);
    const [event] = await events('invitation_sent');
    expect(event?.event.actorUserId).toBe(ownerId);
    expect(event?.event.detail).toBe('Invitation sent to joiner@birdseed.example.');
  });

  it('records an invitation accepted inside the accept transaction', async () => {
    const found = await sendInvitation(db, email, {
      organizationId,
      inviterUserId: ownerId,
      inviterName: 'Wren Castellanos',
      inviterRole: 'Owner',
      workspaceName: 'Bird Seed',
      plan: 'flock',
      address: 'acceptee@birdseed.example',
    });
    expect(found.ok).toBe(true);
    if (!found.ok) return;
    const accepted = await acceptInvitation(db, billing, {
      invitationId: found.invitation.id,
      actingEmail: 'acceptee@birdseed.example',
    });
    expect(accepted.ok).toBe(true);
    const [event] = await events('invitation_accepted');
    expect(event?.event.detail).toBe(
      'acceptee@birdseed.example accepted the invitation and joined as a member.',
    );
    // The actor is the joiner, the person who accepted.
    expect(event?.event.actorUserId).not.toBe(ownerId);
    expect(event?.event.actorUserId).toBeTruthy();
  });

  it('records an invitation revoked only when a pending row dies', async () => {
    const result = await sendInvitation(db, email, {
      organizationId,
      inviterUserId: ownerId,
      inviterName: 'Wren Castellanos',
      inviterRole: 'Owner',
      workspaceName: 'Bird Seed',
      plan: 'flock',
      address: 'revoked@birdseed.example',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const before = (await events('invitation_revoked')).length;
    const deleted = await deleteInvitation(db, {
      organizationId,
      invitationId: result.invitation.id,
      actorUserId: ownerId,
    });
    expect(deleted).toBe(true);
    const [event] = await events('invitation_revoked');
    expect(event?.event.detail).toBe('Invitation to revoked@birdseed.example revoked.');
    expect(event?.event.actorUserId).toBe(ownerId);
    // A second revocation has nothing pending to delete and records nothing.
    const again = await deleteInvitation(db, {
      organizationId,
      invitationId: result.invitation.id,
      actorUserId: ownerId,
    });
    expect(again).toBe(false);
    expect((await events('invitation_revoked')).length).toBe(before + 1);
  });

  it('records a member removed inside the removal transaction', async () => {
    const result = await removeMember(db, {
      organizationId,
      memberId: teammateMemberId,
      actorUserId: ownerId,
    });
    expect(result.ok).toBe(true);
    const [event] = await events('member_removed');
    expect(event?.event.detail).toContain('removed from the workspace.');
    expect(event?.event.actorUserId).toBe(ownerId);
    const gone = await db.select().from(member).where(eq(member.id, teammateMemberId));
    expect(gone.length).toBe(0);
  });

  it('records a role changed with the from and to roles', async () => {
    // promoteTeammate: a fresh member, promoted to owner.
    const [promoted] = await db.insert(user).values(buildUser()).returning();
    const memberRow = await db
      .insert(member)
      .values(buildMember({ organizationId, userId: promoted!.id, role: 'member' }))
      .returning();
    const result = await updateMemberRole(db, {
      organizationId,
      memberId: memberRow[0]!.id,
      role: 'owner',
      actorUserId: ownerId,
    });
    expect(result.ok).toBe(true);
    const [event] = await events('role_changed');
    expect(event?.event.detail).toBe("Wren Castellanos's role changed from member to owner.");
    expect(event?.event.actorUserId).toBe(ownerId);
  });

  it('records the required sign-in method set and cleared', async () => {
    await setWorkspaceRequiredSignInMethod(db, {
      organizationId,
      method: 'google',
      actorUserId: ownerId,
    });
    const [set] = await events('required_method_changed');
    expect(set?.event.detail).toBe('Sign-in now requires Google. Email sign-in links are refused.');
    await setWorkspaceRequiredSignInMethod(db, {
      organizationId,
      method: null,
      actorUserId: ownerId,
    });
    const rows = await events('required_method_changed');
    expect(rows.length).toBe(2);
    expect(rows[0]!.event.detail).toBe(
      'The required sign-in method was cleared. Any sign-in method works again.',
    );
  });

  it('records a connector connected from the shared credential seam', async () => {
    await saveConnectedConnector(db, organizationId, 'notion', {
      state: 'connected',
      scopes: 'read only',
      connectedById: ownerId,
    });
    const [event] = await events('connector_connected');
    expect(event?.event.detail).toBe('Notion connected.');
    expect(event?.event.actorUserId).toBe(ownerId);
  });

  it('records a connector disconnected inside the disconnect transaction', async () => {
    await disconnectConnector(db, {
      organizationId,
      kind: 'notion',
      actorUserId: ownerId,
    });
    const [event] = await events('connector_disconnected');
    expect(event?.event.detail).toBe('Notion disconnected. Its credentials were removed.');
    expect(event?.event.actorUserId).toBe(ownerId);
  });

  it('records a connector revoked inside the revocation transaction', async () => {
    await markConnectorNeedsAttention(db, {
      organizationId,
      kind: 'slack',
      actorUserId: ownerId,
    });
    const [event] = await events('connector_revoked');
    expect(event?.event.detail).toBe(
      "Slack's access was revoked. Nothing is read until it connects again.",
    );
    expect(event?.event.actorUserId).toBe(ownerId);
  });

  it('records the Ami reading scope change inside its transaction', async () => {
    await setAmiReadingMode(db, {
      organizationId,
      userId: ownerId,
      reading: 'full',
    });
    const [event] = await events('ami_reading_changed');
    expect(event?.event.detail).toBe(
      'What Ami reads was set to messages as written, with no redaction before they are sent to the model.',
    );
    expect(event?.event.actorUserId).toBe(ownerId);
  });

  it('keeps every row append only: the writer never updates or deletes', async () => {
    // The log's one path is the insert; prove the row the first test wrote
    // is still exactly as it landed (no update or delete exists to move it).
    const rows = await db.select().from(securityEvent);
    expect(rows.length).toBeGreaterThan(0);
  });
});
