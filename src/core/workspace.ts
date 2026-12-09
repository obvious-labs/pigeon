/**
 * The signed-in person's workspace (W-63): every page resolves it once,
 * server-side, from the session's user. A person with no workspace has not
 * finished setup — the setup routes own that flow, so this is a loud error
 * rather than a silent empty inbox.
 */
import { getOrganization, getWorkspaceIdForUser } from '@/data-access/workspace';
import type { AnyDb } from '@/data-access/types';

/** The workspace row, re-exported for the edges (OD4-11). */
export { getOrganization };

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
