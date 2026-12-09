'use server';

import { requireWorkspaceContext } from '@/auth/workspace';
import { setReturnFlight } from '@/core/flocks/service';

/**
 * The Return flight card's switch action (K-7): arming or disarming is
 * logged as an event, so the card's history shows who changed it and when.
 */
export async function setReturnFlightAction(
  flockId: string,
  armed: boolean,
): Promise<{ ok: boolean }> {
  const { db, organizationId, userId } = await requireWorkspaceContext();
  return setReturnFlight(db, {
    organizationId,
    flockId,
    armed,
    actorUserId: userId,
  });
}
