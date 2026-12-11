/**
 * The workspace deletion service (issue #332): the owner's typed-name
 * confirmation gate and the one destructive call. The gate's words live
 * here so the dialog and the server check draw the same sentences; the
 * match is exact and case-sensitive, the server's check is the gate and
 * the client's is a courtesy.
 */
import { getOrganization } from '@/data-access/workspace';
import { deleteWorkspaceRow } from '@/data-access/workspace-deletion';
import type { AnyDb } from '@/data-access/types';

import { workspaceDeletedDetail } from '@/core/security/events';

/** The dialog's title: the workspace's name, so the act names its subject. */
export function deleteWorkspaceTitle(name: string): string {
  return `Delete ${name}?`;
}

/** The dialog's body: what goes, what does not, the one way out. */
export function deleteWorkspaceWords(name: string): string {
  return (
    `Deleting ${name} removes everyone’s access, every pending invitation, ` +
    `every connector and the credentials they hold, every conversation and ` +
    `message, the Ami configuration, and this workspace’s security log. ` +
    `Your own account is not deleted, and every seat frees at once. ` +
    `There is no way back.`
  );
}

/** The field label: the typed confirmation's instruction. */
export function deleteWorkspaceFieldLabel(name: string): string {
  return `Type "${name}" to confirm`;
}

/** The confirm button's words. */
export const DELETE_WORKSPACE_CONFIRM = 'Delete this workspace';

/** The mismatch refusal: nothing was deleted, said plainly. */
export const DELETE_WORKSPACE_MISMATCH = 'The name does not match. Nothing was deleted.';

/**
 * The typed name must match the workspace's name exactly, character for
 * character. A trimmed-but-case-sensitive comparison: the trim forgives
 * a stray space around a paste, nothing else.
 */
export function workspaceNameMatches(typed: string, stored: string): boolean {
  return typed.trim() === stored;
}

export type DeleteWorkspaceResult =
  { ok: true } | { ok: false; code: 'not_found' | 'name_mismatch' };

/**
 * The owner's deletion: the confirmation gate, then the destructive
 * write with its security event (issue #331) in the same transaction. A
 * mismatched name refuses without deleting anything.
 */
export async function deleteWorkspace(
  db: AnyDb,
  input: { organizationId: string; typedName: string; actorUserId: string | null },
): Promise<DeleteWorkspaceResult> {
  const workspace = await getOrganization(db, input.organizationId);
  if (!workspace) {
    return { ok: false, code: 'not_found' };
  }
  if (!workspaceNameMatches(input.typedName, workspace.name)) {
    return { ok: false, code: 'name_mismatch' };
  }
  await deleteWorkspaceRow(db, {
    organizationId: input.organizationId,
    audit: {
      action: 'workspace_deleted',
      detail: workspaceDeletedDetail(workspace.name),
      actorUserId: input.actorUserId,
    },
  });
  return { ok: true };
}
