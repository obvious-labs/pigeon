'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { requireWorkspaceContext } from '@/auth/workspace';
import { castNestVote } from '@/core/connectors/connect';
import { actionFail, actionOk, type ActionResult } from '@/core/shared/action-result';

/**
 * The nest's "I want this" server action (CK-3): one vote per signed-in
 * person per nest connector, backed by the connector_vote table — the count
 * the card and the changelog display. The core service validates the key
 * and the database's unique index makes a double vote impossible either way.
 */
export async function castConnectorVoteAction(key: string): Promise<ActionResult<null>> {
  const { db, userId } = await requireWorkspaceContext();
  // Zod first (OD10-10): a bounded non-empty key before the service's own
  // validation runs.
  if (!z.string().min(1).max(100).safeParse(key).success) {
    return actionFail('Unknown connector.');
  }
  await castNestVote(db, { personId: userId, connectorKey: key });
  revalidatePath('/connectors');
  return actionOk(null);
}
