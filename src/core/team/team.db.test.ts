import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { eq } from 'drizzle-orm';

import {
  acceptInvitation,
  alreadyOnTeamRefusal,
  invitationSentWords,
  INVITATION_TTL_DAYS,
  NOT_AN_EMAIL,
  sendInvitation,
} from './service';
import { getInvitationDetail, listPendingInvitations } from '@/data-access/team';
import { member, organization, user } from '@/db/schema';
import { buildMember, buildOrganization, buildUser } from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import type { TestDb } from '@/testing/testDb';
import { createEmailDouble } from '@/emulated/email-double';
import type { EmailDouble } from '@/emulated/email-double';

describe('team invitations (W-61, W-63, W-79)', () => {
  let db: TestDb;
  let email: EmailDouble;

  beforeAll(async () => {
    db = await testDb();
    email = createEmailDouble();
  });

  afterAll(async () => {
    await db.client.close();
  });

  async function seedWorkspace(name = 'Bird Seed') {
    const org = await db.db.insert(organization).values(buildOrganization({ name })).returning();
    const inviter = await db.db.insert(user).values(buildUser()).returning();
    await db.db
      .insert(member)
      .values(buildMember({ organizationId: org[0]!.id, userId: inviter[0]!.id }));
    return { org: org[0]!, inviter: inviter[0]! };
  }

  it('emails the invitation and lists it pending (W-61)', async () => {
    const { org, inviter } = await seedWorkspace();
    const result = await sendInvitation(db.db, email, {
      organizationId: org.id,
      inviterUserId: inviter.id,
      inviterName: inviter.name,
      inviterRole: 'Head of customers',
      workspaceName: org.name,
      plan: 'flock',
      address: 'new@birdseed.example',
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.invitation.status).toBe('pending');
      expect(result.seatQuote).not.toBeNull();
    }
    expect(email.outbox).toHaveLength(1);
    expect(email.outbox[0]?.to).toBe('new@birdseed.example');
    expect(email.outbox[0]?.html).toContain(`join/${result.ok ? result.invitation.id : ''}`);

    const pending = await listPendingInvitations(db.db, org.id);
    expect(pending).toHaveLength(1);
    expect(pending[0]?.email).toBe('new@birdseed.example');
    expect(pending[0]?.inviterName).toBe(inviter.name);
  });

  it('refuses an address that is not an email (W-61)', async () => {
    const { org, inviter } = await seedWorkspace();
    const sentBefore = email.outbox.length;
    for (const bad of ['not-an-email', 'wren at birdseed', '']) {
      const result = await sendInvitation(db.db, email, {
        organizationId: org.id,
        inviterUserId: inviter.id,
        inviterName: inviter.name,
        inviterRole: 'Head of customers',
        workspaceName: org.name,
        plan: 'flock',
        address: bad,
      });
      expect(result).toMatchObject({ ok: false, code: 'not_an_email', message: NOT_AN_EMAIL });
    }
    expect(email.outbox).toHaveLength(sentBefore);
  });

  it('refuses someone already on the team, naming them (W-61)', async () => {
    const { org, inviter } = await seedWorkspace();
    const teammate = await db.db.insert(user).values(buildUser()).returning();
    await db.db
      .insert(member)
      .values(buildMember({ organizationId: org.id, userId: teammate[0]!.id }));
    const result = await sendInvitation(db.db, email, {
      organizationId: org.id,
      inviterUserId: inviter.id,
      inviterName: inviter.name,
      inviterRole: 'Head of customers',
      workspaceName: org.name,
      plan: 'flock',
      address: teammate[0]!.email,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('already_on_team');
      expect(result.message).toBe(
        `${alreadyOnTeamRefusal(teammate[0]!.name).lead}${alreadyOnTeamRefusal(teammate[0]!.name).rest}`,
      );
    }
  });

  it('expires an invitation after its seven days (W-79)', async () => {
    const { org, inviter } = await seedWorkspace();
    const sent = await sendInvitation(db.db, email, {
      organizationId: org.id,
      inviterUserId: inviter.id,
      inviterName: inviter.name,
      inviterRole: 'Head of customers',
      workspaceName: org.name,
      plan: 'flock',
      address: 'late@birdseed.example',
    });
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;
    const invited = await db.db
      .insert(user)
      .values(
        buildUser({
          email: 'late@birdseed.example',
        }),
      )
      .returning();
    const dayAfterExpiry = new Date();
    dayAfterExpiry.setDate(dayAfterExpiry.getDate() + INVITATION_TTL_DAYS + 1);
    const accepted = await acceptInvitation(db.db, {
      invitationId: sent.invitation.id,
      actingEmail: invited[0]!.email,
      now: dayAfterExpiry,
    });
    expect(accepted).toEqual({ ok: false, outcome: 'expired' });
  });

  it('accepts once, then the link is used (W-79)', async () => {
    const { org, inviter } = await seedWorkspace();
    const sent = await sendInvitation(db.db, email, {
      organizationId: org.id,
      inviterUserId: inviter.id,
      inviterName: inviter.name,
      inviterRole: 'Head of customers',
      workspaceName: org.name,
      plan: 'flock',
      address: 'once@birdseed.example',
    });
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;
    const invitee = await db.db
      .insert(user)
      .values(
        buildUser({
          email: 'once@birdseed.example',
        }),
      )
      .returning();

    const first = await acceptInvitation(db.db, {
      invitationId: sent.invitation.id,
      actingEmail: invitee[0]!.email,
    });
    expect(first).toEqual({
      ok: true,
      organizationId: org.id,
      email: 'once@birdseed.example',
      workspaceName: org.name,
    });

    const second = await acceptInvitation(db.db, {
      invitationId: sent.invitation.id,
      actingEmail: invitee[0]!.email,
    });
    expect(second).toEqual({ ok: false, outcome: 'used' });
  });

  it("joins the invitation's workspace, never the actor's (W-63)", async () => {
    const birdSeed = await seedWorkspace('Bird Seed');
    const other = await seedWorkspace('Other Workspace');
    const sent = await sendInvitation(db.db, email, {
      organizationId: birdSeed.org.id,
      inviterUserId: birdSeed.inviter.id,
      inviterName: birdSeed.inviter.name,
      inviterRole: 'Head of customers',
      workspaceName: birdSeed.org.name,
      plan: 'flock',
      address: 'wren.other@birdseed.example',
    });
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;
    const outsider = await db.db
      .insert(user)
      .values(
        buildUser({
          email: 'wren.other@birdseed.example',
        }),
      )
      .returning();
    await db.db
      .insert(member)
      .values(buildMember({ organizationId: other.org.id, userId: outsider[0]!.id }));

    const joined = await acceptInvitation(db.db, {
      invitationId: sent.invitation.id,
      actingEmail: outsider[0]!.email,
    });
    expect(joined).toEqual({
      ok: true,
      organizationId: birdSeed.org.id,
      email: 'wren.other@birdseed.example',
      workspaceName: birdSeed.org.name,
    });
  });

  it('refuses a mismatched identity from claiming the invitation (W-63)', async () => {
    const { org, inviter } = await seedWorkspace();
    const sent = await sendInvitation(db.db, email, {
      organizationId: org.id,
      inviterUserId: inviter.id,
      inviterName: inviter.name,
      inviterRole: 'Head of customers',
      workspaceName: org.name,
      plan: 'flock',
      address: 'invited@birdseed.example',
    });
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;
    const stranger = await db.db.insert(user).values(buildUser()).returning();
    const accepted = await acceptInvitation(db.db, {
      invitationId: sent.invitation.id,
      actingEmail: stranger[0]!.email,
    });
    expect(accepted).toEqual({ ok: false, outcome: 'email_mismatch' });
  });

  it('names the inviter in the invitation list (W-60)', async () => {
    const sentAt = new Date('2026-12-08T10:00:00Z');
    const sameDay = new Date('2026-12-08T15:00:00Z');
    const nextDay = new Date('2026-12-09T09:00:00Z');
    expect(invitationSentWords(sentAt, sameDay, 'Wren Castellanos')).toBe(
      'Invited by Wren Castellanos, sent today',
    );
    expect(invitationSentWords(sentAt, nextDay, 'Wren Castellanos')).toMatch(/^Sent /);
  });

  it('names an invitee whose row magic-link sign-in created empty (W-61)', async () => {
    const { org, inviter } = await seedWorkspace();
    const sent = await sendInvitation(db.db, email, {
      organizationId: org.id,
      inviterUserId: inviter.id,
      inviterName: inviter.name,
      inviterRole: 'Head of customers',
      workspaceName: org.name,
      plan: 'flock',
      address: 'backfill@birdseed.example',
    });
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;
    // What Better Auth's magic-link flow creates before acceptance.
    const created = await db.db
      .insert(user)
      .values(buildUser({ email: 'backfill@birdseed.example', name: '' }))
      .returning();
    expect(created[0]!.name).toBe('');

    const accepted = await acceptInvitation(db.db, {
      invitationId: sent.invitation.id,
      actingEmail: 'backfill@birdseed.example',
    });
    expect(accepted.ok).toBe(true);

    const named = await db.db
      .select({ name: user.name })
      .from(user)
      .where(eq(user.email, 'backfill@birdseed.example'));
    expect(named[0]!.name).toBe('backfill');
  });

  it('never sends the invitation email from a blank inviter name — it refuses loudly (W-79)', async () => {
    // The legacy row: a magic-link sign-in before the create-hook left the
    // user row's name empty on the deployed database.
    const blank = await db.db
      .insert(user)
      .values(buildUser({ name: '', email: 'wren.castellanos@birdseed.example' }))
      .returning();
    const org = await db.db.insert(organization).values(buildOrganization()).returning();
    await db.db
      .insert(member)
      .values(buildMember({ organizationId: org[0]!.id, userId: blank[0]!.id }));

    const sentBefore = email.outbox.length;
    await expect(
      sendInvitation(db.db, email, {
        organizationId: org[0]!.id,
        inviterUserId: blank[0]!.id,
        inviterName: blank[0]!.name,
        inviterRole: 'Head of customers',
        workspaceName: org[0]!.name,
        plan: 'flock',
        address: 'blank-inviter@birdseed.example',
      }),
    ).rejects.toThrow(/inviter/);
    expect(email.outbox).toHaveLength(sentBefore);
  });

  it("hands the join page the inviter's email, so a blank-name row still renders a person (W-79)", async () => {
    const { org, inviter } = await seedWorkspace();
    const sent = await sendInvitation(db.db, email, {
      organizationId: org.id,
      inviterUserId: inviter.id,
      inviterName: inviter.name,
      inviterRole: 'Head of customers',
      workspaceName: org.name,
      plan: 'flock',
      address: 'detail@birdseed.example',
    });
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;
    // Simulate the legacy blank row the deployed database carries.
    await db.db.update(user).set({ name: '' }).where(eq(user.id, inviter.id));

    const detail = await getInvitationDetail(db.db, sent.invitation.id);
    expect(detail?.inviterName).toBe('');
    expect(detail?.inviterEmail).toBe(inviter.email);
  });
});
