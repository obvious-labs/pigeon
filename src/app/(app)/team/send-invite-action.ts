'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import {
  RoleRefusedError,
  SeatLockedError,
  requireOwnerContext,
  type WorkspaceContext,
} from '@/auth/workspace';
import { OVER_FLEDGLING_SEATS } from '@/core/billing/seats';
import { personDisplayName } from '@/core/shared/names';
import {
  defaultEmailConnector,
  sendInvitation,
  NOT_AN_EMAIL,
  NOT_OWNER_REFUSAL,
  type SendInvitationResult,
} from '@/core/team/service';
import { findMemberByEmail } from '@/core/team/data';
import { getOrganization } from '@/core/workspace';
import { getSubscription } from '@/core/billing/data';
import type { PlanId } from '@/core/billing/plans';
import { requireAuthSession } from '@/auth/session';

import type { InviteFormState } from './invite-form';

/**
 * The invite card's email field: any non-blank string reaches the service,
 * which refuses a malformed address with the prototype's own sentence
 * (NOT_AN_EMAIL) — the words the form draws, not a generic schema error.
 *
 * ActionResult exemption (written down): this action is a
 * `useActionState` form edge — its return IS the form state (message,
 * tone, email, boldLead) the card draws, a richer envelope than
 * ActionResult's one error line. The input still parses with Zod below.
 */
const InviteEmailInput = z.string();

/**
 * The "Send invite" server action (W-61, W-79): the app edge for one
 * invitation. The session names the inviter and their workspace — an ID in
 * the form body is never trusted; the seat quote comes back in the same
 * form-state as the refusals and the sent line.
 *
 * ActionResult exemption (written down): the return is the
 * `useActionState` form state the card draws — a richer envelope than
 * ActionResult's one error line. The input still parses with Zod below.
 */
export async function sendInviteAction(
  _prev: InviteFormState | undefined,
  formData: FormData,
): Promise<InviteFormState> {
  const rawAddress = formData.get('email');
  const typedAddress = typeof rawAddress === 'string' ? rawAddress : '';

  // The owner gate (decision 0031): the invite form is a workspace
  // setting — sending one, and choosing the invited role, is the owner's
  // act. The gate composes the workspace context, the seat lockout (W-71)
  // and the role check in one call. A refusal is returned as the form's
  // own error state (B2): this is a useActionState edge, so a thrown
  // gate error would crash the page into the error boundary instead of
  // speaking the product's words (the Dec 10 member-walk finding).
  let context: WorkspaceContext;
  try {
    context = await requireOwnerContext();
  } catch (error) {
    if (error instanceof RoleRefusedError) {
      return { message: NOT_OWNER_REFUSAL, tone: 'error', email: typedAddress };
    }
    if (error instanceof SeatLockedError) {
      return { message: OVER_FLEDGLING_SEATS, tone: 'error', email: typedAddress };
    }
    throw error;
  }
  const { db, organizationId, userId } = context;
  // The invitation names its inviter — the session's name and address, the
  // two fields the workspace context deliberately does not carry.
  const { user } = await requireAuthSession();
  const [workspace, subscription, membership] = await Promise.all([
    getOrganization(db, organizationId),
    getSubscription(db, organizationId),
    findMemberByEmail(db, organizationId, user.email),
  ]);
  const parsed = InviteEmailInput.safeParse(typedAddress);

  if (!parsed.success || parsed.data.trim() === '') {
    return { message: NOT_AN_EMAIL, tone: 'error', email: '' };
  }
  const checked = parsed.data;

  // The invited role rides the form (criterion A4, decision 0030); the
  // service validates it and refuses an unknown one with NOT_A_ROLE.
  const pickedRole = formData.get('role');
  const role = typeof pickedRole === 'string' && pickedRole !== '' ? pickedRole : undefined;

  const result: SendInvitationResult = await sendInvitation(db, defaultEmailConnector(), {
    organizationId,
    inviterUserId: userId,
    // The invitation names its inviter — a legacy user row created empty by
    // a pre-hook magic-link sign-in (W-79) must still render a person here,
    // the same fallback the team page and account menu use.
    inviterName: personDisplayName(user.name, user.email),
    inviterRole: membership?.jobTitle ?? 'a teammate',
    workspaceName: workspace?.name ?? 'the workspace',
    plan: (subscription?.plan ?? 'fledgling') as PlanId,
    address: checked,
    role,
  });

  if (!result.ok) {
    // The already-on-team refusal bolds the person's name, per the
    // prototype: "<b>Kwame Oyelaran is already on the team.</b> Check the
    // address, or invite someone new."
    const boldLead =
      result.code === 'already_on_team'
        ? `${result.refusedName} is already on the team.`
        : undefined;
    const rest =
      result.code === 'already_on_team'
        ? ' Check the address, or invite someone new.'
        : result.message;
    return { message: rest, tone: 'error', email: checked, boldLead };
  }

  revalidatePath('/team');
  // W-72 (B-7): on Flock the invite names the price increase and the new
  // total; the quote is computed in the service, so the success state
  // carries it instead of discarding it. A Fledgling invite (no quote)
  // keeps the prototype's bare sent line.
  const quote = result.seatQuote
    ? ` The price goes up by ${result.seatQuote.increase} a month, to ${result.seatQuote.newTotal}.`
    : '';
  return {
    message: `Invitation sent to ${result.invitation.email}. Their seat starts when they join.${quote}`,
    tone: 'success',
    email: '',
  };
}
