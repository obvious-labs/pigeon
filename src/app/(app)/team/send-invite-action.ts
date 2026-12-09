'use server';

import { revalidatePath } from 'next/cache';

import { requireAuthSession } from '@/auth/session';
import {
  defaultEmailConnector,
  sendInvitation,
  NOT_AN_EMAIL,
  type SendInvitationResult,
} from '@/core/team/service';
import { findMemberByEmail, getOrganization } from '@/data-access/team';
import { getSubscription } from '@/data-access/billing';
import { resolveWorkspaceId } from '@/core/workspace';
import type { PlanId } from '@/core/billing/plans';
import { getDb } from '@/db';

import type { InviteFormState } from './invite-form';

/**
 * The "Send invite" server action (W-61, W-79): the app edge for one
 * invitation. The session names the inviter and their workspace — an ID in
 * the form body is never trusted; the seat quote comes back in the same
 * form-state as the refusals and the sent line.
 */
export async function sendInviteAction(
  _prev: InviteFormState | undefined,
  formData: FormData,
): Promise<InviteFormState> {
  const { user } = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, user.id);
  const [workspace, subscription, membership] = await Promise.all([
    getOrganization(db, organizationId),
    getSubscription(db, organizationId),
    findMemberByEmail(db, organizationId, user.email),
  ]);
  const address = formData.get('email');

  if (typeof address !== 'string' || address.trim() === '') {
    return { message: NOT_AN_EMAIL, tone: 'error', email: '' };
  }

  const result: SendInvitationResult = await sendInvitation(db, defaultEmailConnector(), {
    organizationId,
    inviterUserId: user.id,
    inviterName: user.name,
    inviterRole: membership?.jobTitle ?? 'a teammate',
    workspaceName: workspace?.name ?? 'the workspace',
    plan: (subscription?.plan ?? 'fledgling') as PlanId,
    address,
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
    return { message: rest, tone: 'error', email: address, boldLead };
  }

  revalidatePath('/team');
  const quote = result.seatQuote;
  return {
    message:
      quote !== null
        ? `Invitation sent to ${result.invitation.email}. Their seat starts when they join: ${quote.increase} a month more, ${quote.newTotal} a month in all.`
        : `Invitation sent to ${result.invitation.email}. Their seat starts when they join.`,
    tone: 'success',
    email: '',
  };
}
