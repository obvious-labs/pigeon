'use server';

import { revalidatePath } from 'next/cache';

import { requireAuthSession } from '@/auth/session';
import {
  defaultEmailConnector,
  sendInvitation,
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
    return { message: 'Enter an email address.', tone: 'error', email: '' };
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
    return { message: result.message, tone: 'error', email: address };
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
