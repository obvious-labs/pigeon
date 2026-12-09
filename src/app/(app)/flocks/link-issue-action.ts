'use server';

import { requireWorkspaceContext } from '@/auth/workspace';
import { actionFail, actionOk, type ActionResult } from '@/core/shared/action-result';
import { githubConnectorForWorkspace } from '@/core/flocks/connectors';
import { linkIssue } from '@/core/flocks/service';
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
): Promise<ActionResult<{ repo: string; issueNumber: number; issueStatus: string }>> {
  const { db, organizationId, userId } = await requireWorkspaceContext();
  // The workspace's own GitHub connection answers the lookup; with none,
  // the action refuses with the connect copy instead of crashing.
  const github = await githubConnectorForWorkspace(db, getEnv(), organizationId);
  if (!github) {
    return actionFail(
      'GitHub is not connected for this workspace. Connect it on the Connectors page.',
    );
  }
  const result = await linkIssue(db, github, {
    organizationId,
    flockId,
    repo,
    issueNumber,
    linkedById: userId,
  });
  if (!result.ok) {
    return actionFail(result.reason);
  }
  return actionOk({
    repo: result.repo,
    issueNumber: result.issueNumber,
    issueStatus: result.issueStatus,
  });
}
