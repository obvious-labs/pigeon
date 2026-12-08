'use server';

import { requireAuthSession } from '@/auth/session';
import { makeFlockFromHunch } from '@/core/flocks/service';
import { resolveWorkspaceId } from '@/core/workspace';
import { getDb } from '@/db';

/**
 * The hunch banner's "Make it a flock" action (K-2): the hunch's sample
 * messages become a flock in the air. The banner shows the made notice
 * and the list refreshes with the new flock in it.
 */
export async function makeFlockFromHunchAction(
  hunchId: string,
): Promise<{ ok: true; title: string; people: number } | { ok: false }> {
  const { user } = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, user.id);
  if (!organizationId) {
    throw new Error(`No workspace for user ${user.id}`);
  }
  const result = await makeFlockFromHunch(db, { organizationId, hunchId });
  if (!result.ok) {
    return { ok: false };
  }
  return { ok: true, title: result.title, people: result.people };
}
