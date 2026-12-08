'use server';

import { requireAuthSession } from '@/auth/session';
import { setReturnFlight } from '@/core/flocks/service';
import { resolveWorkspaceId } from '@/core/workspace';
import { getDb } from '@/db';

/**
 * The Return flight card's switch action (K-7): arming or disarming is
 * logged as an event, so the card's history shows who changed it and when.
 */
export async function setReturnFlightAction(
  flockId: string,
  armed: boolean,
): Promise<{ ok: boolean }> {
  const { user } = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, user.id);
  if (!organizationId) {
    throw new Error(`No workspace for user ${user.id}`);
  }
  return setReturnFlight(db, {
    organizationId,
    flockId,
    armed,
    actorUserId: user.id,
  });
}
