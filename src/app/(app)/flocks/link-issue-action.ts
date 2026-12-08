'use server';

import { requireAuthSession } from '@/auth/session';
import { flockLiveConnectors } from '@/core/flocks/connectors';
import { linkIssue } from '@/core/flocks/service';
import { resolveWorkspaceId } from '@/core/workspace';
import { getDb } from '@/db';

/**
 * The flock detail's issue-link action (K-6): the number is validated
 * against GitHub before the link is stored; a valid link arms Return
 * flight (K-7).
 */
export async function linkIssueAction(
  flockId: string,
  repo: string,
  issueNumber: number,
): Promise<
  | { ok: true; repo: string; issueNumber: number; issueStatus: string }
  | { ok: false; reason: string }
> {
  const { user } = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, user.id);
  if (!organizationId) {
    throw new Error(`No workspace for user ${user.id}`);
  }
  return linkIssue(db, flockLiveConnectors().github, {
    organizationId,
    flockId,
    repo,
    issueNumber,
    linkedById: user.id,
  });
}
