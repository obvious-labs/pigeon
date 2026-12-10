'use server';

import { requireWorkspaceContext } from '@/auth/workspace';
import {
  actionFail,
  actionInputFail,
  actionOk,
  type ActionResult,
} from '@/core/shared/action-result';
import { retryMissedReturnFlightNotes } from '@/core/flocks/service';
import { flockLiveConnectors, gmailConnectorForWorkspace } from '@/core/flocks/connectors';
import { z } from 'zod';

/**
 * The partial card's retry affordance (K-11): the same note goes out once
 * more, only to the people whose note was not delivered. People already
 * told are never sent a second note.
 */
export async function retryMissedNotesAction(
  flockId: string,
): Promise<ActionResult<{ sent: number; failed: number }>> {
  if (!z.string().min(1).safeParse(flockId).success) return actionInputFail();
  const { db, organizationId } = await requireWorkspaceContext();
  const result = await retryMissedReturnFlightNotes(
    db,
    async (_db, organizationId) => ({
      gmail: await gmailConnectorForWorkspace(db, organizationId),
      ...(await flockLiveConnectors(db, organizationId)).delivery,
    }),
    {
      organizationId,
      flockId,
    },
  );
  if (!result.ok) {
    return actionFail('The retry could not run. No second note was sent. Try again.');
  }
  return actionOk({ sent: result.sent, failed: result.failed });
}
