'use server';

import { requireWorkspaceContext } from '@/auth/workspace';
import { dismissHunchForever } from '@/core/flocks/service';

/**
 * The hunch banner's "Not related" action (K-3): the hunch is dismissed and
 * Ami never raises that hunch again. The banner shows the dismissed notice
 * with the sample size it carried.
 */
export async function dismissHunchAction(
  hunchId: string,
): Promise<{ ok: boolean; sampleSize: number }> {
  const { db, organizationId } = await requireWorkspaceContext();
  return dismissHunchForever(db, { organizationId, hunchId });
}
