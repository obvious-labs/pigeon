'use server';

import { requireAuthSession } from '@/auth/session';
import { dismissHunchForever } from '@/core/flocks/service';
import { resolveWorkspaceId } from '@/core/workspace';
import { getDb } from '@/db';

/**
 * The hunch banner's "Not related" action (K-3): the hunch is dismissed and
 * Ami never raises that hunch again. The banner shows the dismissed notice
 * with the sample size it carried.
 */
export async function dismissHunchAction(
  hunchId: string,
): Promise<{ ok: boolean; sampleSize: number }> {
  const { user } = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, user.id);
  if (!organizationId) {
    throw new Error(`No workspace for user ${user.id}`);
  }
  return dismissHunchForever(db, { organizationId, hunchId });
}
