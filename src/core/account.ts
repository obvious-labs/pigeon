/**
 * The person's account security (issue #330): their own active sessions
 * and the end-session write. The layering matches workspace.ts: thin
 * service wrappers over the query layer, no guards here — the scoping
 * (a person reaches only their own rows) lives in the queries.
 */
import { isTwoFactorEnabled, listOwnSessions, revokeOwnSessionRow } from '@/data-access/account';
import type { AnyDb } from '@/data-access/types';

/**
 * The person's two-step verification state, read per request: true when
 * the factor is armed for the signed-in person.
 */
export function myTwoFactorEnabled(db: AnyDb, userId: string): Promise<boolean> {
  return isTwoFactorEnabled(db, userId);
}

/** The person's active sessions, newest first, for the sessions screen. */
export function listMySessions(db: AnyDb, userId: string) {
  return listOwnSessions(db, userId);
}

/**
 * The end-session write: true when the row existed and was deleted. The
 * session is read from the database on every request, so the deleted
 * row signs that browser out on its very next request.
 */
export function revokeMySession(
  db: AnyDb,
  input: { userId: string; sessionId: string },
): Promise<boolean> {
  return revokeOwnSessionRow(db, input.userId, input.sessionId);
}
