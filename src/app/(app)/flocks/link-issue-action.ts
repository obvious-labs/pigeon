'use server';

import { requireWorkspaceContext } from '@/auth/workspace';
import {
  actionFail,
  actionInputFail,
  actionOk,
  type ActionResult,
} from '@/core/shared/action-result';
import { githubConnectorForWorkspace } from '@/core/flocks/connectors';
import { linkIssue } from '@/core/flocks/service';
import { getEnv } from '@/env';
import { z } from 'zod';

/** A client-supplied id: a non-empty string (OD10-10). */
const Id = z.string().min(1);

/** The GitHub repo slug: owner/name, as the connector's lookup spells it. */
const RepoInput = z.string().regex(/^[\w.-]+\/[\w.-]+$/);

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
  const parsed = z
    .object({ flockId: Id, repo: RepoInput, issueNumber: z.number().int().positive() })
    .safeParse({ flockId, repo, issueNumber });
  if (!parsed.success) return actionInputFail();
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
    flockId: parsed.data.flockId,
    repo: parsed.data.repo,
    issueNumber: parsed.data.issueNumber,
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
