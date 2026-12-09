'use server';

import { requireWorkspaceContext } from '@/auth/workspace';
import { actionFail, actionOk, type ActionResult } from '@/core/shared/action-result';
import { dismissHunchForever } from '@/core/flocks/service';

/**
 * The hunch banner's "Not related" action (K-3): the hunch is dismissed and
 * Ami never raises that hunch again. The banner shows the dismissed notice
 * with the sample size it carried.
 */
export async function dismissHunchAction(
  hunchId: string,
): Promise<ActionResult<{ sampleSize: number }>> {
  const { db, organizationId } = await requireWorkspaceContext();
  const result = await dismissHunchForever(db, { organizationId, hunchId });
  if (!result.ok) {
    return actionFail('That hunch was already dismissed.');
  }
  return actionOk({ sampleSize: result.sampleSize });
}
