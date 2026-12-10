'use server';

import { requireWorkspaceContext } from '@/auth/workspace';
import { actionFail, actionOk, type ActionResult } from '@/core/shared/action-result';
import { setReturnFlight } from '@/core/flocks/service';

/**
 * The Return flight card's switch action (K-7): arming or disarming is
 * logged as an event, so the card's history shows who changed it and when.
 */
export async function setReturnFlightAction(
  flockId: string,
  armed: boolean,
): Promise<ActionResult<null>> {
  const { db, organizationId, userId } = await requireWorkspaceContext();
  const result = await setReturnFlight(db, {
    organizationId,
    flockId,
    armed,
    actorUserId: userId,
  });
  if (!result.ok) {
    return actionFail('The switch could not be moved. Nothing was changed. Try again.');
  }
  return actionOk(null);
}
