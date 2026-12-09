'use server';

import { requireAuthSession } from '@/auth/session';
import { retryMissedReturnFlightNotes } from '@/core/flocks/service';
import { resolveWorkspaceId } from '@/core/workspace';
import { getDb } from '@/db';
import { flockLiveConnectors } from '@/core/flocks/connectors';

/**
 * The partial card's retry affordance (K-11): the same note goes out once
 * more, only to the people whose note was not delivered. People already
 * told are never sent a second note.
 */
export async function retryMissedNotesAction(
  flockId: string,
): Promise<{ ok: boolean; sent?: number; failed?: number }> {
  const { user } = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, user.id);
  if (!organizationId) {
    throw new Error(`No workspace for user ${user.id}`);
  }
  const result = await retryMissedReturnFlightNotes(db, flockLiveConnectors().delivery, {
    organizationId,
    flockId,
  });
  if (!result.ok) {
    return { ok: false };
  }
  return { ok: true, sent: result.sent, failed: result.failed };
}
