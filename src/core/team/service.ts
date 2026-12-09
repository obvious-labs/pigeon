/**
 * The team service (track 8): inviting a colleague (W-61, W-79) and
 * accepting the invitation (one click from the email). Every function takes
 * the db handle and the workspace's organizationId — scope by construction
 * (AGENTS.md). Refusals carry the prototype's exact words.
 */
import { z } from 'zod';

import {
  backfillUserName,
  countMembers,
  findMemberByEmail,
  findUserByEmail,
  getInvitationDetail,
  insertInvitation,
  insertInviteeUser,
  insertMember,
  listPendingInvitations,
  markInvitationAccepted,
  type InvitationRow,
} from '@/data-access/team';
import type { AnyDb } from '@/data-access/types';
import { InviteEmail } from '@/emails/pigeon';
import { renderEmail } from '@/emails/render';
import { checkInviteSeats, FLEDGLING_SEAT_REFUSAL } from '@/core/billing/seats';
import { createEmailConnector } from '@/integrations/email';
import type { EmailConnector } from '@/integrations/email/types';
import type { PlanId } from '@/integrations/billing/types';
import { resolveAdapterMode } from '@/integrations/modes';
import { getEnv } from '@/env';

/** The email connector an invitation send uses when no test supplies one. */
export function defaultEmailConnector(): EmailConnector {
  return createEmailConnector(resolveAdapterMode(getEnv()));
}

/** An invitation lives a week; the invitee can join any time inside it. */
export const INVITATION_TTL_DAYS = 7;

/** The refusals, word for word from the team prototype (W-61). */
export const NOT_AN_EMAIL = 'Enter an email address, like name@example.com.';

/** Already-on-team refusal: the prototype bolds the person's name. */
export function alreadyOnTeamRefusal(name: string): { lead: string; rest: string } {
  return {
    lead: `${name} is already on the team.`,
    rest: ' Check the address, or invite someone new.',
  };
}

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
      code: 'not_an_email' | 'already_on_team' | 'already_invited' | 'over_fledgling_seats';
      message: string;
      refusedName?: string;
    };

const emailSchema = z.string().trim().toLowerCase().email();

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

  // 3. Already invited and still pending? One live invite per address.
  const pending = await listPendingInvitations(db, input.organizationId);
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

  // 5. Record the invitation, then send the email through the adapter.
  const expiresAt = new Date(now);
  expiresAt.setDate(expiresAt.getDate() + INVITATION_TTL_DAYS);
  const invitation = await insertInvitation(db, {
    organizationId: input.organizationId,
    email: address,
    status: 'pending',
    expiresAt,
    inviterId: input.inviterUserId,
    createdAt: now,
  });
  const inviteUrl = `${getEnv().appUrl}/join/${invitation.id}`;
  const rendered = await renderEmail(
    InviteEmail({
      inviterName: input.inviterName,
      inviterRole: input.inviterRole,
      workspaceName: input.workspaceName,
      inviteUrl,
    }),
  );
  await email.send({
    from: 'Pigeon <hello@trypigeon.app>',
    to: address,
    subject: `${input.inviterName} invited you to ${input.workspaceName} on Pigeon`,
    html: rendered.html,
    text: rendered.text,
  });
  if (resolveAdapterMode(getEnv()) === 'emulated') {
    // Emulated mode delivers to an in-memory outbox nobody can open, so the
    // link would be unreachable in dev and previews; surface it in the log
    // where a checker reads it (BUILD-NOTES, T8).
    console.info(`[emulated email] invitation for ${address}: ${inviteUrl}`);
  }
  return { ok: true, invitation, seatQuote: seatCheck.ok ? (seatCheck.quote ?? null) : null };
}

/** How accepting turned out — the join action's discriminated result. */
export type AcceptInvitationResult =
  | { ok: true; organizationId: string; email: string; workspaceName: string }
  | { ok: false; outcome: 'used' | 'expired' | 'email_mismatch' };

/**
 * One-click accept (W-61, W-79): the acting identity must match the
 * invitation's email, the invitation must be pending and unexpired, and the
 * new member row is scoped to the invitation's workspace — never the
 * actor's (a workspace-B user clicking workspace A's link joins A).
 */
export async function acceptInvitation(
  db: AnyDb,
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
    return { ok: true } as const;
  });
  if (!accepted.ok) {
    // Lost a race: another tab accepted first. The link is used.
    return { ok: false, outcome: 'used' };
  }
  return {
    ok: true,
    organizationId: found.invitation.organizationId,
    email: invitee?.email ?? found.invitation.email,
    workspaceName: found.workspaceName,
  };
}
