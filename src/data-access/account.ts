/** The person's own sign-in sessions and their revocation (issue #330). */
import { and, desc, eq, gt } from 'drizzle-orm';

import { session, user } from '@/db/schema';
import type { AnyDb } from './types';

/**
 * The person's two-step verification state, read from the user row on
 * every request: the session's inferred type does not carry the
 * two-factor column, and the screen's card shows the live state.
 */
export async function isTwoFactorEnabled(db: AnyDb, userId: string): Promise<boolean> {
  const rows = await db
    .select({ twoFactorEnabled: user.twoFactorEnabled })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  return rows[0]?.twoFactorEnabled === true;
}

/**
 * The person's active sessions, newest first — the rows behind the
 * sessions screen. Read from the database on every request (src/auth
 * never caches a session in a cookie), so a deleted row is a signed-out
 * browser on the very next request.
 */
export async function listOwnSessions(db: AnyDb, userId: string) {
  return db
    .select({
      id: session.id,
      ipAddress: session.ipAddress,
      userAgent: session.userAgent,
      createdAt: session.createdAt,
      expiresAt: session.expiresAt,
    })
    .from(session)
    .where(and(eq(session.userId, userId), gt(session.expiresAt, new Date())))
    .orderBy(desc(session.createdAt));
}

/** The end-session write (the person's own revoke, issue #330): one
 * scoped delete. The WHERE carries the person's id, so a foreign or
 * invented session id is a no-op, never another person's row. The user
 * row is untouched — identity, not a session.
 */
export async function revokeOwnSessionRow(
  db: AnyDb,
  userId: string,
  sessionId: string,
): Promise<boolean> {
  let ended = false;
  await db.transaction(async (tx) => {
    // The existence read keeps the boolean honest: a foreign or invented
    // id ends nothing and reports so.
    const rows = await tx
      .select({ id: session.id })
      .from(session)
      .where(and(eq(session.id, sessionId), eq(session.userId, userId)))
      .limit(1);
    if (!rows[0]) return;
    await tx.delete(session).where(eq(session.id, sessionId));
    ended = true;
  });
  return ended;
}
