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
import { requiredMethodChangedDetail } from '@/core/security/events';

/** The workspace row, re-exported for the edges. */
export { getOrganization, getRequiredSignInMethod };

/**
 * The workspace id read, re-exported for the edges (S-3): page edges
 * resolve the person's workspace id directly and route a person with none
 * to /start — the resolve is deliberately separate from any creation.
 */
export { getWorkspaceIdForUser };

/**
 * The workspace's required sign-in method (issue #330), written through
 * the owner-gated edge: the domain step the settings action calls. The
 * auth plugin's two magic-link doors read the same policy table, so a
 * cleared requirement reopens the email link on the next send.
 */
export async function setWorkspaceRequiredSignInMethod(
  db: AnyDb,
  input: { organizationId: string; method: 'google' | null; actorUserId?: string },
): Promise<void> {
  // The policy write and its security log line (issue #331) commit
  // together: the event rides the same transaction the setter opens.
  await setRequiredSignInMethod(db, input, {
    action: 'required_method_changed',
    detail: requiredMethodChangedDetail(input.method),
    actorUserId: input.actorUserId ?? null,
  });
}

/** @public — the setup edge catches it by name (T2b's territory). */
export class WorkspaceMissingError extends Error {
  constructor(userId: string) {
    super(`person ${userId} belongs to no workspace; setup is not finished`);
    this.name = 'WorkspaceMissingError';
  }
}
