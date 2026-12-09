'use server';

import { requireWorkspaceContext } from '@/auth/workspace';
import { requireAuthSession } from '@/auth/session';
import { actionFail, actionOk, type ActionResult } from '@/core/shared/action-result';
import { flockLiveConnectors } from '@/core/flocks/connectors';
import { sendFlockUpdate } from '@/core/flocks/service';

/**
 * The flock detail's update action (K-12): one written update goes to
 * every member once, on their own channel, with the partial count in the
 * card's words when some deliveries fail.
 */
export async function sendFlockUpdateAction(
  flockId: string,
  body: string,
): Promise<ActionResult<{ sent: number; failed: number }>> {
  const { db, organizationId, userId } = await requireWorkspaceContext();
  // The update's byline is the signed-in person's name — the one field the
  // workspace context deliberately does not carry.
  const { user } = await requireAuthSession();
  const result = await sendFlockUpdate(db, flockLiveConnectors().delivery, {
    organizationId,
    flockId,
    senderId: userId,
    senderName: user.name ?? 'A teammate',
    body,
  });
  if (!result.ok) {
    return actionFail('That flock is no longer in the air.');
  }
  return actionOk({ sent: result.sent, failed: result.failed });
}
