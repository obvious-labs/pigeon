/** The person's own sign-in sessions, their revocation, and account deletion (issues #330, #332). */
import { and, count, desc, eq, gt } from 'drizzle-orm';

import { member, organization, session, user } from '@/db/schema';
import { recordSecurityEvent, type NewSecurityEventInput } from './security-events';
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

/**
 * The person's workspace memberships, oldest membership first (issue
 * #332). Oldest first because the deletion gate is about stewardship: a
 * person who is the only owner of their first workspace holds something
 * no member can relieve them of, whatever newer workspaces say.
 */
export async function listMyMemberships(
  db: AnyDb,
  userId: string,
): Promise<{ organizationId: string; role: string }[]> {
  return db
    .select({ organizationId: member.organizationId, role: member.role })
    .from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .where(eq(member.userId, userId))
    .orderBy(organization.createdAt, member.createdAt);
}

/**
 * The gate behind account deletion (issue #332): a person cannot delete
 * their account while they are the only owner of any workspace. Someone
 * else holding the owner role is what releases them; a member, even the
 * last person in a workspace, is free to go, and the seat they occupied
 * frees with the member row.
 */
export async function findSoleOwnership(db: AnyDb, userId: string): Promise<string | undefined> {
  const memberships = await listMyMemberships(db, userId);
  for (const membership of memberships) {
    if (membership.role !== 'owner') continue;
    const rows = await db
      .select({ value: count() })
      .from(member)
      .where(and(eq(member.organizationId, membership.organizationId), eq(member.role, 'owner')));
    if ((rows[0]?.value ?? 0) <= 1) return membership.organizationId;
  }
  return undefined;
}

/**
 * The account deletion write (issue #332): the user row's own foreign
 * keys do the work inside one transaction — sessions, the Better Auth
 * account links, the two-step factor and every workspace membership go
 * by their cascade rules, and attribution columns elsewhere were built
 * `set null` for exactly this day. The security event goes in the same
 * transaction as the row that explains it; it is written before the
 * delete, because after it the log cannot name the actor's workspace.
 * Every workspace the person belonged to gets a line, and the fact that
 * the person's row is gone afterwards is why the detail carries the
 * email: the log loses the join that would have named them.
 */
export async function deleteMyAccount(
  db: AnyDb,
  input: { userId: string; audit: Omit<NewSecurityEventInput, 'organizationId'> },
): Promise<boolean> {
  const memberships = await listMyMemberships(db, input.userId);
  await db.transaction(async (tx) => {
    for (const membership of memberships) {
      await recordSecurityEvent(tx, {
        organizationId: membership.organizationId,
        action: input.audit.action,
        detail: input.audit.detail,
        actorUserId: input.audit.actorUserId,
      });
    }
    const rows = await tx.delete(user).where(eq(user.id, input.userId)).returning();
    return rows.length > 0;
  });
  return true;
}
