'use server';

import { requireAuthSession } from '@/auth/session';
import { sendFlockUpdate } from '@/core/flocks/service';
import { resolveWorkspaceId } from '@/core/workspace';
import { getDb } from '@/db';
import { getEnv } from '@/env';
import { createEmailConnector } from '@/integrations/email';
import { createSlackConnector } from '@/integrations/slack';
import { resolveAdapterMode } from '@/integrations/modes';

/**
 * The flock detail's update action (K-12): one written update goes to
 * every member once, on their own channel, with the partial count in the
 * card's words when some deliveries fail.
 */
export async function sendFlockUpdateAction(
  flockId: string,
  body: string,
): Promise<{ ok: true; sent: number; failed: number } | { ok: false; reason: string }> {
  const { user } = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, user.id);
  if (!organizationId) {
    throw new Error(`No workspace for user ${user.id}`);
  }
  const mode = resolveAdapterMode(getEnv());
  return sendFlockUpdate(
    db,
    { slack: createSlackConnector(mode), email: createEmailConnector(mode) },
    {
      organizationId,
      flockId,
      senderId: user.id,
      senderName: user.name ?? 'A teammate',
      body,
    },
  );
}
