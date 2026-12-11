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
import {
  deleteInvitation,
  removeMember,
  updateMemberRole,
  INVITATION_GONE_REFUSAL,
  memberRefusalWords,
  NOT_OWNER_REFUSAL,
} from '@/core/team/service';

/**
 * The Team screen's owner edges (OD-19 WP2), over the service WP1 shipped:
 * remove a member, change a role, revoke a pending invitation. Each one
 * opens with `requireOwnerContext()` — the workspace context, the seat
 * lockout and the role check composed (decision 0031) — and maps the
 * service's refusal codes onto the service's words (criterion B2: a
 * designed sentence, never a raw RoleRefusedError string).
 */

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
