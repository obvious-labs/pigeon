'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { RoleRefusedError, requireOwnerContext } from '@/auth/workspace';
import {
  actionFailLogged,
  actionInputFail,
  actionOk,
  type ActionResult,
} from '@/core/shared/action-result';
import { deleteInvitation, removeMember, updateMemberRole } from '@/core/team/service';

/**
 * The Team screen's owner edges (OD-19 WP2), over the service WP1 shipped:
 * remove a member, change a role, revoke a pending invitation. Each one
 * opens with `requireOwnerContext()` — the workspace context, the seat
 * lockout and the role check composed (decision 0031) — and maps the
 * service's refusal codes onto the product's words (criterion B2: a
 * designed sentence, never a raw RoleRefusedError string).
 */

/** The words a member (or a stale signed-out tab) draws on an owner-gated call. */
export const NOT_OWNER_REFUSAL =
  'Only the workspace’s owner can manage the team. Nothing was changed.';

/** The roster moved under the caller: a refresh is the recovery. */
export const MEMBER_GONE_REFUSAL =
  'This person is no longer on the team. Refresh the page to see the roster as it is.';

/** The last-owner guard (criterion A5): the workspace keeps one owner. */
export const LAST_OWNER_REFUSAL =
  'The workspace must keep one owner. Make another person an owner first, then try again.';

export const NOT_A_ROLE_REFUSAL = 'Choose a role for this teammate: member or owner.';

/** The invitation row is gone (revoked or accepted elsewhere): a refresh is the recovery. */
export const INVITATION_GONE_REFUSAL =
  'This invitation is no longer pending. Refresh the page to see the list as it is.';

/** A service code's words (B2). Pure, so the tests can pin every refusal. */
export function memberRefusalWords(code: 'not_a_member' | 'not_a_role' | 'last_owner'): string {
  if (code === 'last_owner') return LAST_OWNER_REFUSAL;
  if (code === 'not_a_role') return NOT_A_ROLE_REFUSAL;
  return MEMBER_GONE_REFUSAL;
}

/** The gate threw on the caller's role: the designed refusal, logged. */
function ownerGateRefusal(event: string): ActionResult<never> {
  return actionFailLogged(NOT_OWNER_REFUSAL, { event, reason: 'not_owner' });
}

const memberIdInput = z.string().min(1);

export async function removeMemberAction(memberId: string): Promise<ActionResult<null>> {
  const id = memberIdInput.safeParse(memberId);
  if (!id.success) return actionInputFail();
  try {
    const { db, organizationId } = await requireOwnerContext();
    const result = await removeMember(db, { organizationId, memberId: id.data });
    if (!result.ok) {
      return actionFailLogged(memberRefusalWords(result.code), {
        event: 'team_remove_member',
        reason: result.code,
        organizationId,
      });
    }
    revalidatePath('/team');
    return actionOk(null);
  } catch (error) {
    if (!(error instanceof RoleRefusedError)) throw error;
    return ownerGateRefusal('team_remove_member');
  }
}

export async function changeMemberRoleAction(
  memberId: string,
  role: string,
): Promise<ActionResult<null>> {
  const [id, parsedRole] = [memberIdInput.safeParse(memberId), z.string().min(1).safeParse(role)];
  if (!id.success || !parsedRole.success) return actionInputFail();
  try {
    const { db, organizationId } = await requireOwnerContext();
    const result = await updateMemberRole(db, {
      organizationId,
      memberId: id.data,
      role: parsedRole.data,
    });
    if (!result.ok) {
      return actionFailLogged(memberRefusalWords(result.code), {
        event: 'team_change_role',
        reason: result.code,
        organizationId,
      });
    }
    revalidatePath('/team');
    return actionOk(null);
  } catch (error) {
    if (!(error instanceof RoleRefusedError)) throw error;
    return ownerGateRefusal('team_change_role');
  }
}

export async function revokeInvitationAction(invitationId: string): Promise<ActionResult<null>> {
  const id = memberIdInput.safeParse(invitationId);
  if (!id.success) return actionInputFail();
  try {
    const { db, organizationId } = await requireOwnerContext();
    const deleted = await deleteInvitation(db, {
      organizationId,
      invitationId: id.data,
    });
    if (!deleted) {
      return actionFailLogged(INVITATION_GONE_REFUSAL, {
        event: 'team_revoke_invitation',
        reason: 'not_pending',
        organizationId,
      });
    }
    revalidatePath('/team');
    return actionOk(null);
  } catch (error) {
    if (!(error instanceof RoleRefusedError)) throw error;
    return ownerGateRefusal('team_revoke_invitation');
  }
}
