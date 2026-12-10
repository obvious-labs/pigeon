'use server';

import { requireWorkspaceContext } from '@/auth/workspace';
import {
  actionFail,
  actionInputFail,
  actionOk,
  type ActionResult,
} from '@/core/shared/action-result';
import { makeFlockFromHunch } from '@/core/flocks/service';
import { HUNCH_STARTERS_ONLY_REFUSAL } from '@/core/flocks/copy';
import { z } from 'zod';

/** A client-supplied id: a non-empty string (OD10-10). */
const Id = z.string().min(1);

/**
 * The hunch banner's "Make it a flock" action (K-2): the hunch's sample
 * messages become a flock in the air. The banner shows the made notice
 * and the list refreshes with the new flock in it.
 */
export async function makeFlockFromHunchAction(
  hunchId: string,
): Promise<ActionResult<{ title: string; people: number }>> {
  if (!Id.safeParse(hunchId).success) return actionInputFail();
  const { db, organizationId } = await requireWorkspaceContext();
  const result = await makeFlockFromHunch(db, { organizationId, hunchId });
  if (!result.ok) {
    if (result.reason === 'starter_taps_only') {
      return actionFail(HUNCH_STARTERS_ONLY_REFUSAL);
    }
    return actionFail('That hunch was already made into a flock.');
  }
  return actionOk({ title: result.title, people: result.people });
}
