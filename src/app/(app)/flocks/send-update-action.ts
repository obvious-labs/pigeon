'use server';

import { requireWorkspaceContext } from '@/auth/workspace';
import { requireAuthSession } from '@/auth/session';
import {
  actionFail,
  actionInputFail,
  actionOk,
  type ActionResult,
} from '@/core/shared/action-result';
import { flockLiveConnectors, gmailConnectorForWorkspace } from '@/core/flocks/connectors';
import { sendFlockUpdate } from '@/core/flocks/service';
import { z } from 'zod';

/** The update's body: a sentence the card draws, never a blank or a dump. */
const UpdateBody = z.string().min(1).max(10_000);

/**
 * The flock detail's update action (K-12): one written update goes to
 * every member once, on their own channel, with the partial count in the
 * card's words when some deliveries fail.
 */
export async function sendFlockUpdateAction(
  flockId: string,
  body: string,
): Promise<ActionResult<{ sent: number; failed: number }>> {
  const parsed = z
    .object({ flockId: z.string().min(1), body: UpdateBody })
    .safeParse({ flockId, body });
  if (!parsed.success) return actionInputFail();
  // The update's byline is the signed-in person's name — the one field the
  // workspace context deliberately does not carry.
  const { user } = await requireAuthSession();
  const { db, organizationId, userId } = await requireWorkspaceContext();
  const result = await sendFlockUpdate(
    db,
    async (_db, organizationId) => ({
      gmail: await gmailConnectorForWorkspace(db, organizationId),
      ...(await flockLiveConnectors(db, organizationId)).delivery,
    }),
    {
      organizationId,
      flockId: parsed.data.flockId,
      senderId: userId,
      senderName: user.name ?? 'A teammate',
      body: parsed.data.body,
    },
  );
  if (!result.ok) {
    return actionFail('That flock is no longer in the air.');
  }
  return actionOk({ sent: result.sent, failed: result.failed });
}
