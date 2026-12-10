'use server';

import { revalidatePath } from 'next/cache';

import { requireWorkspaceContext } from '@/auth/workspace';
import { castNestVote } from '@/core/connectors/connect';

/**
 * The nest's "I want this" server action (CK-3): one vote per signed-in
 * person per nest connector, backed by the connector_vote table — the count
 * the card and the changelog display. The core service validates the key
 * and the database's unique index makes a double vote impossible either way.
 */
export async function castConnectorVoteAction(key: string): Promise<void> {
  const { db, userId } = await requireWorkspaceContext();
  await castNestVote(db, { personId: userId, connectorKey: key });
  revalidatePath('/connectors');
}
