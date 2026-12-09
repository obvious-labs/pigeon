'use server';

import { requireAuthSession } from '@/auth/session';
import { githubConnectorForWorkspace } from '@/core/flocks/connectors';
import { linkIssue } from '@/core/flocks/service';
import { resolveWorkspaceId } from '@/core/workspace';
import { getDb } from '@/db';
import { getEnv } from '@/env';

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
  // The workspace's own GitHub connection answers the lookup; with none,
  // the action refuses with the connect copy instead of crashing.
  const github = await githubConnectorForWorkspace(db, getEnv(), organizationId);
  if (!github) {
    return {
      ok: false,
      reason: 'GitHub is not connected for this workspace. Connect it on the Connectors page.',
    };
  }
  return linkIssue(db, github, {
    organizationId,
    flockId,
    repo,
    issueNumber,
    linkedById: user.id,
  });
}
