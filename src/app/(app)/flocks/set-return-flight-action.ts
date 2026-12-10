'use server';

import { requireWorkspaceContext } from '@/auth/workspace';
import {
  actionFail,
  actionInputFail,
  actionOk,
  type ActionResult,
} from '@/core/shared/action-result';
import { setReturnFlight } from '@/core/flocks/service';
import { z } from 'zod';

/**
 * The Return flight card's switch action (K-7): arming or disarming is
 * logged as an event, so the card's history shows who changed it and when.
 */
export async function setReturnFlightAction(
  flockId: string,
  armed: boolean,
): Promise<ActionResult<null>> {
  const parsed = z
    .object({ flockId: z.string().min(1), armed: z.boolean() })
    .safeParse({ flockId, armed });
  if (!parsed.success) return actionInputFail();
  const { db, organizationId, userId } = await requireWorkspaceContext();
  const result = await setReturnFlight(db, {
    organizationId,
    flockId: parsed.data.flockId,
    armed: parsed.data.armed,
    actorUserId: userId,
  });
  if (!result.ok) {
    return actionFail('The switch could not be moved. Nothing was changed. Try again.');
  }
  return actionOk(null);
}
