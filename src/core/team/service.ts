/**
 * The team service (track 8): inviting a colleague (W-61, W-79) and
 * accepting the invitation (one click from the email). Every function takes
 * the db handle and the workspace's organizationId — scope by construction
 * (AGENTS.md). Refusals carry the prototype's exact words.
 */
import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import {
  backfillUserName,
  countMembers,
  countOwners,
  deletePendingInvitation,
  findMemberByEmail,
  findMemberById,
  findMemberPersonName,
  findUserByEmail,
  getInvitationDetail,
  insertInvitation,
  insertInviteeUser,
  insertMember,
  listPendingInvitations,
  markInvitationAccepted,
  removeMemberRow,
  updateMemberRoleRow,
  type InvitationRow,
} from '@/data-access/team';
import { recordSecurityEvent } from '@/data-access/security-events';
import { getSubscription } from '@/data-access/billing';
import type { AnyDb } from '@/data-access/types';
import { InviteEmail, pigeonSender } from '@/emails/pigeon';
import { renderEmail } from '@/emails/render';
import { checkInviteSeats, FLEDGLING_SEAT_REFUSAL, recordJoinedSeat } from '@/core/billing/seats';
import { createEmailConnector } from '@/integrations/email';
import type { EmailConnector } from '@/integrations/email/types';
import type { BillingAdapter, PlanId } from '@/integrations/billing/types';
import { resolveAdapterMode } from '@/integrations/modes';
import { getEnv } from '@/env';
import {
  invitationAcceptedDetail,
  invitationRevokedDetail,
  invitationSentDetail,
  memberRemovedDetail,
  roleChangedDetail,
} from '@/core/security/events';

/**
 * The one role set an invitation or a member row may carry (decision 0030;
 * 0003's distinction stands). Parsed at the service's own boundary so no
 * caller can mint a role the codebase never compares against.
 */
export const TEAM_ROLES = ['member', 'owner'] as const;
export type TeamRole = (typeof TEAM_ROLES)[number];

/** The email connector an invitation send uses when no test supplies one. */
export function defaultEmailConnector(): EmailConnector {
  return createEmailConnector(resolveAdapterMode(getEnv()));
}

/** An invitation lives a week; the invitee can join any time inside it. */
export const INVITATION_TTL_DAYS = 7;

/** The refusals, word for word from the team prototype (W-61). */
export const NOT_AN_EMAIL = 'Enter an email address, like name@example.com.';

/**
 * A refused send (Q-4): the product's own words — a short sentence and
 * what to do next — never the transport's raw error or Next's error page.
 */
export const INVITE_SEND_REFUSED = 'The invitation didn’t send. Wait a moment and try again.';

/** Already-on-team refusal: the prototype bolds the person's name. */
export function alreadyOnTeamRefusal(name: string): { lead: string; rest: string } {
  return {
    lead: `${name} is already on the team.`,
    rest: ' Check the address, or invite someone new.',
  };
}

/** The invited role must be one the codebase knows (decision 0030). */
export const NOT_A_ROLE = 'Choose a role for this invitation: member or owner.';

/**
 * The prototype's invitation-list time words: "Sent just now" inside the
 * hour, "sent today" inside the day it was sent, otherwise the date.
 */
export function invitationSentWords(sentAt: Date, now: Date, inviterName?: string | null): string {
  const ageMs = now.getTime() - sentAt.getTime();
  if (ageMs < 60 * 60 * 1000) return 'Sent just now';
  const sameDay =
    sentAt.getFullYear() === now.getFullYear() &&
    sentAt.getMonth() === now.getMonth() &&
    sentAt.getDate() === now.getDate();
  if (sameDay) return `Invited by ${inviterName ?? 'a teammate'}, sent today`;
  return `Sent ${sentAt.toLocaleDateString('en-US', { timeZone: 'UTC' })}`;
}

export type SendInvitationResult =
  | {
      ok: true;
      invitation: InvitationRow;
      /** The Flock seat quote for Billing (W-72); null on Fledgling. */
      seatQuote: { increase: string; newTotal: string } | null;
    }
  | {
      ok: false;
      code:
        | 'not_an_email'
        | 'not_a_role'
        | 'already_on_team'
        | 'already_invited'
        | 'over_fledgling_seats'
        | 'email_failed';
      message: string;
      refusedName?: string;
    };

const emailSchema = z.string().trim().toLowerCase().email();

/** The invitee's role the acceptance will grant (decision 0030). Default member. */
export function resolveInvitedRole(role: string | null | undefined): TeamRole {
  return TEAM_ROLES.find((candidate) => candidate === role) ?? 'member';
}

export async function sendInvitation(
  db: AnyDb,
  email: EmailConnector,
  input: {
    organizationId: string;
    inviterUserId: string;
    inviterName: string;
    inviterRole: string;
    workspaceName: string;
    plan: PlanId;
    address: string;
    /** The role acceptance grants (decision 0030): 'member' or 'owner'. */
    role?: string;
    now?: Date;
  },
): Promise<SendInvitationResult> {
  const now = input.now ?? new Date();
  const address = input.address.trim().toLowerCase();

  // 1. It must be an email address (W-61's refusal).
  const parsed = emailSchema.safeParse(address);
  if (!parsed.success) {
    return { ok: false, code: 'not_an_email', message: NOT_AN_EMAIL };
  }

  // 1b. The invited role is one of the set (decision 0030) — never a
  // spelling the codebase does not compare against.
  if (input.role !== undefined && !TEAM_ROLES.includes(input.role as TeamRole)) {
    return { ok: false, code: 'not_a_role', message: NOT_A_ROLE };
  }

  // 2. Already on THIS workspace's team? (W-61's other refusal, with the name.)
  const existingMember = await findMemberByEmail(db, input.organizationId, address);
  if (existingMember) {
    const refusal = alreadyOnTeamRefusal(existingMember.name);
    return {
      ok: false,
      code: 'already_on_team',
      message: `${refusal.lead}${refusal.rest}`,
      refusedName: existingMember.name,
    };
  }

  // 3. Already invited and still pending? One live invite per address —
  // an expired invitation no longer counts (T-1).
  const pending = await listPendingInvitations(db, input.organizationId, now);
  if (pending.some((row) => row.email.toLowerCase() === address)) {
    return { ok: false, code: 'already_invited', message: `${address} already has an invitation.` };
  }

  // 4. The seat metering check (W-68/W-72) — before any email goes out.
  const membersInUse = await countMembers(db, input.organizationId);
  const seatCheck = checkInviteSeats({
    plan: input.plan,
    membersInUse,
    pendingInvites: pending.length,
  });
  if (!seatCheck.ok) {
    return {
      ok: false,
      code: 'over_fledgling_seats',
      message: `${FLEDGLING_SEAT_REFUSAL} Open Billing`,
    };
  }

  // 5. Send first, then record (T-2): the id is minted here so the email
  // can carry the join link, but the row is written only after the
  // adapter accepts the send. A Resend decline must leave no pending row
  // behind — a stranded row would block re-inviting the address and
  // hold a phantom seat (T-1's math).
  const invitationId = randomUUID();
  const expiresAt = new Date(now);
  expiresAt.setDate(expiresAt.getDate() + INVITATION_TTL_DAYS);
  const inviteUrl = `${getEnv().appUrl}/join/${invitationId}`;
  const rendered = await renderEmail(
    InviteEmail({
      inviterName: input.inviterName,
      inviterRole: input.inviterRole,
      workspaceName: input.workspaceName,
      inviteUrl,
    }),
  );
  try {
    await email.send({
      from: pigeonSender(),
      to: address,
      subject: `${input.inviterName} invited you to ${input.workspaceName} on Pigeon`,
      html: rendered.html,
      text: rendered.text,
    });
  } catch (error) {
    // The person caused this state, so it speaks the product's words
    // (Q-4) — the raw transport error goes to the server log only.
    console.error('[team] The invitation email was refused by the transport.', error);
    return { ok: false, code: 'email_failed', message: INVITE_SEND_REFUSED };
  }
  // The pending row and its security log line (issue #331) commit together:
  // an invitation that fails to record is never created.
  const invitation = await db.transaction(async (tx) => {
    const row = await insertInvitation(tx, {
      id: invitationId,
      organizationId: input.organizationId,
      email: address,
      // The invited role rides the row (decision 0030): acceptance grants
      // exactly what the inviter chose, never a re-derivation.
      role: resolveInvitedRole(input.role),
      status: 'pending',
      expiresAt,
      inviterId: input.inviterUserId,
      createdAt: now,
    });
    await recordSecurityEvent(tx, {
      organizationId: input.organizationId,
      action: 'invitation_sent',
      detail: invitationSentDetail(address),
      actorUserId: input.inviterUserId,
    });
    return row;
  });
  if (resolveAdapterMode(getEnv()) === 'emulated') {
    // Emulated mode delivers to an in-memory outbox nobody can open, so the
    // link would be unreachable in dev and previews; surface it in the log
    // where a checker reads it (T8).
    console.info(`[emulated email] invitation for ${address}: ${inviteUrl}`);
  }
  return { ok: true, invitation, seatQuote: seatCheck.ok ? (seatCheck.quote ?? null) : null };
}

/** How accepting turned out — the join action's discriminated result. */
export type AcceptInvitationResult =
  | { ok: true; organizationId: string; email: string; workspaceName: string }
  | { ok: false; outcome: 'used' | 'expired' | 'email_mismatch' | 'over_seats' };

/**
 * One-click accept (W-61, W-79): the acting identity must match the
 * invitation's email, the invitation must be pending and unexpired, and
 * the new member row is scoped to the invitation's workspace — never the
 * actor's (a workspace-B user clicking workspace A's link joins A). The
 * seat cap is re-checked here, at accept time (B-4): a Flock invitation
 * accepted after a downgrade must not land past Fledgling's 2-seat cap.
 * The billing adapter carries the join's Stripe seat sync (B-6); the
 * edge passes the mode-resolved connector, the email connector's seam.
 */
export async function acceptInvitation(
  db: AnyDb,
  billing: BillingAdapter,
  input: { invitationId: string; actingEmail: string; now?: Date },
): Promise<AcceptInvitationResult> {
  const now = input.now ?? new Date();
  const found = await getInvitationDetail(db, input.invitationId);
  if (!found || found.invitation.status !== 'pending') {
    return { ok: false, outcome: 'used' };
  }
  if (found.invitation.expiresAt.getTime() <= now.getTime()) {
    return { ok: false, outcome: 'expired' };
  }
  if (found.invitation.email.toLowerCase() !== input.actingEmail.trim().toLowerCase()) {
    return { ok: false, outcome: 'email_mismatch' };
  }

  const invitee = await findUserByEmail(db, found.invitation.email);
  let inviteeId: string;
  // The accept stamp, the member row and the user backfill commit together:
  // a half-applied acceptance would spend the invite without seating the
  // teammate (or seat them twice across tabs).
  const accepted = await db.transaction(async (tx) => {
    // The seat re-check runs on the same transaction that seats the
    // person (B-4): members in use plus the invitations still holding
    // seats — an expired one holds none (T-1). Failing here leaves the
    // invitation pending, so the person can join once a seat opens.
    const organizationId = found.invitation.organizationId;
    const plan = ((await getSubscription(tx, organizationId))?.plan ?? 'fledgling') as PlanId;
    const membersInUse = await countMembers(tx, organizationId);
    const pendingInvites = (await listPendingInvitations(tx, organizationId, now)).length;
    if (!checkInviteSeats({ plan, membersInUse, pendingInvites }).ok) {
      return { ok: false, outcome: 'over_seats' } as const;
    }
    if (invitee) {
      inviteeId = invitee.id;
      // Magic-link sign-in creates the user row with an empty name before the
      // invitation is accepted; backfill it so the roster has a name to show.
      if (invitee.name === '') {
        await backfillUserName(tx, invitee.id, found.invitation.email);
      }
    } else {
      inviteeId = await insertInviteeUser(tx, found.invitation.email);
    }

    const accepted = await markInvitationAccepted(tx, found.invitation.id);
    if (!accepted) {
      // Lost a race: another tab accepted first. The link is used.
      return { ok: false, outcome: 'used' } as const;
    }
    await insertMember(tx, {
      organizationId: found.invitation.organizationId,
      userId: inviteeId,
      role: found.invitation.role ?? 'member',
    });
    // The security log's acceptance line (issue #331) commits inside the
    // same transaction: a member row that fails to record never seats.
    await recordSecurityEvent(tx, {
      organizationId: found.invitation.organizationId,
      action: 'invitation_accepted',
      detail: invitationAcceptedDetail(found.invitation.email, found.invitation.role ?? 'member'),
      actorUserId: inviteeId,
    });
    // The seat count moves when the person joins, never at invite time
    // (W-72, B-6); null when the plan meters no seats.
    const seatCount = await recordJoinedSeat(tx, found.invitation.organizationId);
    return { ok: true, seatCount } as const;
  });
  if (!accepted.ok) {
    // Over the cap: the transaction left the invitation pending (B-4),
    // so the person can join once a seat opens. Only a lost race — another
    // tab accepting first — reports the link as used.
    if (accepted.outcome === 'over_seats') {
      return { ok: false, outcome: 'over_seats' };
    }
    return { ok: false, outcome: 'used' };
  }
  if (accepted.seatCount !== null) {
    // Stripe's quantity follows the row (W-72): the next invoice charges
    // the new seat count (test mode only, W-77). The join stands even
    // when the sync is refused — the loud catch keeps the failure visible
    // without erroring a completed join, the same seam the intake edges use.
    try {
      await billing.updateQuantity(found.invitation.organizationId, accepted.seatCount);
    } catch (error) {
      console.error('[billing] The Stripe seat quantity did not sync after a join.', error);
    }
  }
  return {
    ok: true,
    organizationId: found.invitation.organizationId,
    email: invitee?.email ?? found.invitation.email,
    workspaceName: found.workspaceName,
  };
}

/** How a removal or demotion turned out — the discriminated refusals. */
export type GuardedMemberResult =
  { ok: true } | { ok: false; code: 'not_a_member' | 'not_a_role' | 'last_owner' };

/** The words a member (or a stale signed-out tab) draws on an owner-gated call. */
export const NOT_OWNER_REFUSAL =
  'Only the workspace’s owner can manage the team. Nothing was changed.';

/** The roster moved under the caller: a refresh is the recovery. */
export const MEMBER_GONE_REFUSAL =
  'This person is no longer on the team. Refresh the page to see the roster as it is.';

/** The last-owner guard: the workspace keeps one owner. */
export const LAST_OWNER_REFUSAL =
  'The workspace must keep one owner. Make another person an owner first, then try again.';

export const NOT_A_ROLE_REFUSAL = 'Choose a role for this teammate: member or owner.';

/** The invitation row is gone (revoked or accepted elsewhere): a refresh is the recovery. */
export const INVITATION_GONE_REFUSAL =
  'This invitation is no longer pending. Refresh the page to see the list as it is.';

/** A guarded-member code's words (criterion B2). Pure, so tests can pin every refusal. */
export function memberRefusalWords(code: 'not_a_member' | 'not_a_role' | 'last_owner'): string {
  if (code === 'last_owner') return LAST_OWNER_REFUSAL;
  if (code === 'not_a_role') return NOT_A_ROLE_REFUSAL;
  return MEMBER_GONE_REFUSAL;
}

/**
 * The owner manages the team's roles (the owner-gate rule, decision
 * 0030). The
 * guard order matters: the role must be a real one, the target must be a
 * member of this workspace, and the last-owner rule is the final read —
 * demoting the only owner would leave a workspace no one controls (and
 * silently disarm the W-71 seat lockout, which stands down without an
 * owner row). Self-demotion is allowed exactly when another owner exists
 * (decision record 0031's second locked choice); the guard below covers
 * it, because the actor demoting themselves is just a demotion of an owner.
 */
export async function updateMemberRole(
  db: AnyDb,
  input: { organizationId: string; memberId: string; role: string; actorUserId?: string },
): Promise<GuardedMemberResult> {
  if (!TEAM_ROLES.includes(input.role as TeamRole)) {
    return { ok: false, code: 'not_a_role' };
  }
  const target = await findMemberById(db, input.organizationId, input.memberId);
  if (!target) {
    return { ok: false, code: 'not_a_member' };
  }
  if (target.role === 'owner' && input.role !== 'owner') {
    if ((await countOwners(db, input.organizationId)) <= 1) {
      return { ok: false, code: 'last_owner' };
    }
  }
  // The role row and its security log line (issue #331) commit together:
  // a change that fails to record never lands.
  const name = await findMemberPersonName(db, input.organizationId, target.userId);
  await db.transaction(async (tx) => {
    await updateMemberRoleRow(tx, input.organizationId, input.memberId, input.role as TeamRole);
    await recordSecurityEvent(tx, {
      organizationId: input.organizationId,
      action: 'role_changed',
      detail: roleChangedDetail(name, target.role, input.role),
      actorUserId: input.actorUserId ?? null,
    });
  });
  return { ok: true };
}

/**
 * The owner removes a member (the owner-removes action, decision
 * 0030). The last-owner rule covers
 * removal too: an owner may be removed (by another owner, or themselves)
 * only while a second owner remains. Removal sweeps the person's sessions
 * in the same stroke — the next request reads no session row and the
 * browser is signed out (the owner-removes action's immediate-
 * revocation mechanism).
 */
export async function removeMember(
  db: AnyDb,
  input: { organizationId: string; memberId: string; actorUserId?: string },
): Promise<GuardedMemberResult> {
  const target = await findMemberById(db, input.organizationId, input.memberId);
  if (!target) {
    return { ok: false, code: 'not_a_member' };
  }
  if (target.role === 'owner' && (await countOwners(db, input.organizationId)) <= 1) {
    return { ok: false, code: 'last_owner' };
  }
  // removeMemberRow commits the member row, the session sweep and the
  // security log's removal line (issue #331) in one transaction.
  const name = await findMemberPersonName(db, input.organizationId, target.userId);
  await removeMemberRow(db, input.organizationId, input.memberId, {
    action: 'member_removed',
    detail: memberRemovedDetail(name),
    actorUserId: input.actorUserId ?? null,
  });
  return { ok: true };
}

/**
 * The owner revokes a pending invitation (the owner-revokes-invite
 * action, decision 0030): the row is deleted,
 * so the join link — which keys off the row — dies in the same stroke.
 * Only a still-pending row of this workspace deletes; an already-accepted
 * invitation's record stays.
 */
export async function deleteInvitation(
  db: AnyDb,
  input: { organizationId: string; invitationId: string; actorUserId?: string },
): Promise<boolean> {
  // The detail line names the address; a row scoped out of this workspace
  // never deletes below, so its address is never recorded.
  const found = await getInvitationDetail(db, input.invitationId);
  const email =
    found && found.invitation.organizationId === input.organizationId
      ? found.invitation.email
      : 'the invited address';
  // The delete and its security log line (issue #331) commit together:
  // a revocation that fails to record never removes the row.
  return db.transaction(async (tx) => {
    const deleted = await deletePendingInvitation(tx, input.organizationId, input.invitationId);
    if (!deleted) return false;
    await recordSecurityEvent(tx, {
      organizationId: input.organizationId,
      action: 'invitation_revoked',
      detail: invitationRevokedDetail(email),
      actorUserId: input.actorUserId ?? null,
    });
    return true;
  });
}
