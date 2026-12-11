import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { eq } from 'drizzle-orm';

import {
  acceptInvitation,
  alreadyOnTeamRefusal,
  deleteInvitation,
  invitationSentWords,
  INVITATION_TTL_DAYS,
  INVITE_SEND_REFUSED,
  NOT_AN_EMAIL,
  sendInvitation,
} from './service';
import { getInvitationDetail, listPendingInvitations } from '@/data-access/team';
import { getSubscription, updateSubscription } from '@/data-access/billing';
import { invitation, member, organization, user } from '@/db/schema';
import { buildMember, buildOrganization, buildUser } from '@/testing/factories';
import { testDb } from '@/testing/testDb';
import type { TestDb } from '@/testing/testDb';
import { createBillingDouble } from '@/emulated/billing-double';
import type { BillingDouble } from '@/emulated/billing-double';
import { createEmailDouble } from '@/emulated/email-double';
import type { EmailDouble } from '@/emulated/email-double';

describe('team invitations (W-61, W-63, W-79)', () => {
  let db: TestDb;
  let email: EmailDouble;
  // The billing double the accepts run against (B-6's sync seam) — a fresh
  // one per file; tests that seed or break it build their own.
  let billing: BillingDouble;

  beforeAll(async () => {
    db = await testDb();
    email = createEmailDouble();
    billing = createBillingDouble();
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

  it('keeps a pending invitation listed and revocable after the invited account is deleted (F-E)', async () => {
    // The re-walk's F-E: an invitation pending to a since-deleted account
    // sat in the list with no revoke control. The list is keyed on the
    // invitation row's email, never on the invitee's user row, so the row
    // must survive the account's deletion and stay revocable. This pins
    // both halves: the invitation stays listed (so the Team screen renders
    // its Revoke button) and the revoke deletes it.
    const { org, inviter } = await seedWorkspace();
    const inviteeEmail = 'soon-deleted@birdseed.example';
    await db.db.insert(user).values(buildUser({ email: inviteeEmail }));
    const sent = await sendInvitation(db.db, email, {
      organizationId: org.id,
      inviterUserId: inviter.id,
      inviterName: inviter.name,
      inviterRole: 'Head of customers',
      workspaceName: org.name,
      plan: 'flock',
      address: inviteeEmail,
    });
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;

    // The invited account is deleted (cascade removes its rows; the
    // invitation references the inviter, never the invitee).
    await db.db.delete(user).where(eq(user.email, inviteeEmail));
    const inviteeGone = await db.db.select().from(user).where(eq(user.email, inviteeEmail));
    expect(inviteeGone).toHaveLength(0);

    const pending = await listPendingInvitations(db.db, org.id);
    expect(pending.map((row) => row.email)).toContain(inviteeEmail);

    const revoked = await deleteInvitation(db.db, {
      organizationId: org.id,
      invitationId: sent.invitation.id,
    });
    expect(revoked).toBe(true);
    const after = await listPendingInvitations(db.db, org.id);
    expect(after.map((row) => row.email)).not.toContain(inviteeEmail);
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
    const accepted = await acceptInvitation(db.db, billing, {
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

    const first = await acceptInvitation(db.db, billing, {
      invitationId: sent.invitation.id,
      actingEmail: invitee[0]!.email,
    });
    expect(first).toEqual({
      ok: true,
      organizationId: org.id,
      email: 'once@birdseed.example',
      workspaceName: org.name,
    });

    const second = await acceptInvitation(db.db, billing, {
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

    const joined = await acceptInvitation(db.db, billing, {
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
    const accepted = await acceptInvitation(db.db, billing, {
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

    const accepted = await acceptInvitation(db.db, billing, {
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

  it('an expired invitation no longer blocks re-inviting (T-1, W-61)', async () => {
    const { org, inviter } = await seedWorkspace();
    const first = await sendInvitation(db.db, email, {
      organizationId: org.id,
      inviterUserId: inviter.id,
      inviterName: inviter.name,
      inviterRole: 'Head of customers',
      workspaceName: org.name,
      plan: 'flock',
      address: 'again@birdseed.example',
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    // Nothing in the codebase flips status to 'expired', so the row ages
    // in place — exactly the deployed state the audit found.
    await db.db
      .update(invitation)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(invitation.id, first.invitation.id));

    // The lapsed row is not a live invite: the list hides it…
    expect(await listPendingInvitations(db.db, org.id)).toHaveLength(0);
    // …and the same address can be invited again.
    const second = await sendInvitation(db.db, email, {
      organizationId: org.id,
      inviterUserId: inviter.id,
      inviterName: inviter.name,
      inviterRole: 'Head of customers',
      workspaceName: org.name,
      plan: 'flock',
      address: 'again@birdseed.example',
    });
    expect(second.ok).toBe(true);
    const rows = await db.db.select().from(invitation).where(eq(invitation.organizationId, org.id));
    expect(rows).toHaveLength(2);
  });

  it('a refused send leaves no invitation row behind and speaks the product’s words (T-2, Q-4)', async () => {
    const { org, inviter } = await seedWorkspace();
    // The transport the audit's failure is: the provider declines the send
    // (resend.ts throws on a non-null error).
    const refusing = {
      send: async () => {
        throw new Error('Resend declined the send: validation_error — bad address');
      },
    };
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const result = await sendInvitation(db.db, refusing as never, {
        organizationId: org.id,
        inviterUserId: inviter.id,
        inviterName: inviter.name,
        inviterRole: 'Head of customers',
        workspaceName: org.name,
        plan: 'flock',
        address: 'refused@birdseed.example',
      });
      expect(result).toMatchObject({
        ok: false,
        code: 'email_failed',
        message: INVITE_SEND_REFUSED,
      });
      // The refusal carries no raw provider words…
      if (!result.ok) expect(result.message).not.toContain('Resend');
      // …and no stranded pending row blocks this address forever.
      const rows = await db.db
        .select()
        .from(invitation)
        .where(eq(invitation.organizationId, org.id));
      expect(rows).toHaveLength(0);
    } finally {
      logged.mockRestore();
    }
  });

  it('a Flock invitation accepted after a downgrade is refused past the 2-seat cap (B-4, W-68)', async () => {
    const { org, inviter } = await seedWorkspace();
    // A second member: the workspace is at Fledgling's cap already.
    const teammate = await db.db.insert(user).values(buildUser()).returning();
    await db.db
      .insert(member)
      .values(buildMember({ organizationId: org.id, userId: teammate[0]!.id }));
    const sent = await sendInvitation(db.db, email, {
      organizationId: org.id,
      inviterUserId: inviter.id,
      inviterName: inviter.name,
      inviterRole: 'Head of customers',
      workspaceName: org.name,
      plan: 'flock',
      address: 'late-to-downgrade@birdseed.example',
    });
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;
    // The downgrade lands after the invite went out.
    await updateSubscription(db.db, org.id, { plan: 'fledgling', seatLimit: 2 });
    const invitee = await db.db
      .insert(user)
      .values(buildUser({ email: 'late-to-downgrade@birdseed.example' }))
      .returning();

    const accepted = await acceptInvitation(db.db, billing, {
      invitationId: sent.invitation.id,
      actingEmail: invitee[0]!.email,
    });
    expect(accepted).toEqual({ ok: false, outcome: 'over_seats' });

    // The invitation is not spent: the person can join once a seat opens.
    const detail = await getInvitationDetail(db.db, sent.invitation.id);
    expect(detail?.invitation.status).toBe('pending');
    const roster = await db.db.select().from(member).where(eq(member.organizationId, org.id));
    expect(roster).toHaveLength(2);
  });

  it("a Flock join moves the seat count and Stripe's quantity (B-6, W-72)", async () => {
    const { org, inviter } = await seedWorkspace();
    await updateSubscription(db.db, org.id, { plan: 'flock', seatCount: 1 });
    const joinBilling = createBillingDouble();
    joinBilling.seedSubscription({
      organizationId: org.id,
      seats: 1,
      currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    });
    const sent = await sendInvitation(db.db, email, {
      organizationId: org.id,
      inviterUserId: inviter.id,
      inviterName: inviter.name,
      inviterRole: 'Head of customers',
      workspaceName: org.name,
      plan: 'flock',
      address: 'joiner@birdseed.example',
    });
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;
    const invitee = await db.db
      .insert(user)
      .values(buildUser({ email: 'joiner@birdseed.example' }))
      .returning();

    const accepted = await acceptInvitation(db.db, joinBilling, {
      invitationId: sent.invitation.id,
      actingEmail: invitee[0]!.email,
    });
    expect(accepted.ok).toBe(true);

    // The row's count and Stripe's quantity moved together.
    const sub = await getSubscription(db.db, org.id);
    expect(sub?.seatCount).toBe(2);
    const atStripe = await joinBilling.getSubscription(org.id);
    expect(atStripe?.seats).toBe(2);
  });

  it('a refused Stripe quantity sync does not strand the join (B-6)', async () => {
    const { org, inviter } = await seedWorkspace();
    await updateSubscription(db.db, org.id, { plan: 'flock', seatCount: 1 });
    const broken = {
      updateQuantity: async () => {
        throw new Error('Stripe is down');
      },
    };
    const sent = await sendInvitation(db.db, email, {
      organizationId: org.id,
      inviterUserId: inviter.id,
      inviterName: inviter.name,
      inviterRole: 'Head of customers',
      workspaceName: org.name,
      plan: 'flock',
      address: 'resilient@birdseed.example',
    });
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;
    const invitee = await db.db
      .insert(user)
      .values(buildUser({ email: 'resilient@birdseed.example' }))
      .returning();
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const accepted = await acceptInvitation(db.db, broken as never, {
        invitationId: sent.invitation.id,
        actingEmail: invitee[0]!.email,
      });
      // The join committed and the seat count moved; only the sync failed,
      // loudly, in the log.
      expect(accepted.ok).toBe(true);
      const sub = await getSubscription(db.db, org.id);
      expect(sub?.seatCount).toBe(2);
      expect(logged).toHaveBeenCalled();
    } finally {
      logged.mockRestore();
    }
  });
});
