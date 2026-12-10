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
import { getSubscription } from '@/data-access/billing';
import type { AnyDb } from '@/data-access/types';
import { InviteEmail } from '@/emails/pigeon';
import { renderEmail } from '@/emails/render';
import { checkInviteSeats, FLEDGLING_SEAT_REFUSAL, recordJoinedSeat } from '@/core/billing/seats';
import { createEmailConnector } from '@/integrations/email';
import type { EmailConnector } from '@/integrations/email/types';
import type { BillingAdapter, PlanId } from '@/integrations/billing/types';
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
        | 'already_on_team'
        | 'already_invited'
        | 'over_fledgling_seats'
        | 'email_failed';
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
      from: 'Pigeon <hello@trypigeon.app>',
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
  const invitation = await insertInvitation(db, {
    id: invitationId,
    organizationId: input.organizationId,
    email: address,
    status: 'pending',
    expiresAt,
    inviterId: input.inviterUserId,
    createdAt: now,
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
