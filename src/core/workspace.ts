/**
 * The signed-in person's workspace (W-63): every page resolves it once,
 * server-side, from the session's user. A person with no workspace has not
 * finished setup — the setup routes own that flow, so this is a loud error
 * rather than a silent empty inbox.
 */
import {
  getOrganization,
  getRequiredSignInMethod,
  getWorkspaceIdForUser,
  setRequiredSignInMethod,
} from '@/data-access/workspace';
import type { AnyDb } from '@/data-access/types';

/** The workspace row, re-exported for the edges. */
export { getOrganization, getRequiredSignInMethod };

/**
 * The workspace's required sign-in method (issue #330), written through
 * the owner-gated edge: the domain step the settings action calls. The
 * auth plugin's two magic-link doors read the same policy table, so a
 * cleared requirement reopens the email link on the next send.
 */
export async function setWorkspaceRequiredSignInMethod(
  db: AnyDb,
  input: { organizationId: string; method: 'google' | null },
): Promise<void> {
  await setRequiredSignInMethod(db, input);
}

/** @public — the setup edge catches it by name (T2b's territory). */
export class WorkspaceMissingError extends Error {
  constructor(userId: string) {
    super(`person ${userId} belongs to no workspace; setup is not finished`);
    this.name = 'WorkspaceMissingError';
  }
}

export async function resolveWorkspaceId(db: AnyDb, userId: string): Promise<string> {
  const organizationId = await getWorkspaceIdForUser(db, userId);
  if (!organizationId) {
    throw new WorkspaceMissingError(userId);
  }
  return organizationId;
}
