'use server';

import { requireWorkspaceContext } from '@/auth/workspace';
import { makeFlockFromHunch } from '@/core/flocks/service';

/**
 * The hunch banner's "Make it a flock" action (K-2): the hunch's sample
 * messages become a flock in the air. The banner shows the made notice
 * and the list refreshes with the new flock in it.
 */
export async function makeFlockFromHunchAction(
  hunchId: string,
): Promise<{ ok: true; title: string; people: number } | { ok: false }> {
  const { db, organizationId } = await requireWorkspaceContext();
  const result = await makeFlockFromHunch(db, { organizationId, hunchId });
  if (!result.ok) {
    return { ok: false };
  }
  return { ok: true, title: result.title, people: result.people };
}
