/**
 * Team data access: the member and invitation queries the core layer calls.
 * Every function takes `organizationId` and filters on it — scope by
 * construction, never by remembering (AGENTS.md, W-63).
 */
import { randomUUID } from 'node:crypto';

import { and, asc, desc, eq, gt, sql } from 'drizzle-orm';

import { invitation, member, organization, session, user } from '@/db/schema';
import { memberUserJoin } from './scoping';
import { recordSecurityEvent, type NewSecurityEventInput } from './security-events';
import type { AnyDb } from './types';

export type MemberRow = typeof member.$inferSelect;
export type InvitationRow = typeof invitation.$inferSelect;
type NewInvitation = typeof invitation.$inferInsert;
type NewMember = typeof member.$inferInsert;

/** A member joined to their user row: what the team page renders. */
export interface MemberWithUser {
  memberId: string;
  role: string;
  jobTitle: string | null;
  userId: string;
  name: string;
  email: string;
  joinedAt: Date;
}

export async function listMembersWithUsers(
  db: AnyDb,
  organizationId: string,
): Promise<MemberWithUser[]> {
  const rows = await db
    .select({
      memberId: member.id,
      role: member.role,
      jobTitle: member.jobTitle,
      userId: user.id,
      name: user.name,
      email: user.email,
      joinedAt: member.createdAt,
    })
    .from(member)
    .innerJoin(user, memberUserJoin)
    .where(eq(member.organizationId, organizationId))
    .orderBy(asc(member.createdAt));
  return rows;
}

/**
 * Pending invitations, oldest first, with the inviter's name. Pending means
 * still pending AND unexpired (T-1): nothing flips a lapsed row's status,
 * so an expired invitation must not count as live here — it would block
 * re-inviting the address forever and hold a phantom seat.
 */
export async function listPendingInvitations(
  db: AnyDb,
  organizationId: string,
  now: Date = new Date(),
): Promise<(Omit<InvitationRow, 'inviterId'> & { inviterName: string | null })[]> {
  const rows = await db
    .select({
      id: invitation.id,
      organizationId: invitation.organizationId,
      email: invitation.email,
      role: invitation.role,
      status: invitation.status,
      expiresAt: invitation.expiresAt,
      createdAt: invitation.createdAt,
      inviterName: user.name,
    })
    .from(invitation)
    .leftJoin(user, eq(invitation.inviterId, user.id))
    .where(
      and(
        eq(invitation.organizationId, organizationId),
        eq(invitation.status, 'pending'),
        gt(invitation.expiresAt, now),
      ),
    )
    .orderBy(desc(invitation.createdAt));
  return rows;
}

/**
 * The invitation row with its workspace and inviter's name, whatever its
 * status — the join route's read: pending shows the join screen, anything
 * else (and any unknown id) shows the expired screen.
 */
export async function getInvitationDetail(
  db: AnyDb,
  invitationId: string,
): Promise<
  | {
      invitation: InvitationRow;
      workspaceName: string;
      inviterName: string | null;
      /** The inviter's address — the join page derives a name from it when the row's own is blank (W-79). */
      inviterEmail: string | null;
    }
  | undefined
> {
  const rows = await db
    .select({
      invitation: invitation,
      workspaceName: organization.name,
      inviterName: user.name,
      inviterEmail: user.email,
    })
    .from(invitation)
    .innerJoin(organization, eq(invitation.organizationId, organization.id))
    .leftJoin(user, eq(invitation.inviterId, user.id))
    .where(eq(invitation.id, invitationId));
  const row = rows[0];
  if (!row) return undefined;
  return {
    invitation: row.invitation,
    workspaceName: row.workspaceName,
    inviterName: row.inviterName,
    inviterEmail: row.inviterEmail,
  };
}

/**
 * The person's own membership row, found by userId — the role checks read
 * the session's identity, never an email spelling from a form or profile.
 */
export async function findMemberByUser(
  db: AnyDb,
  organizationId: string,
  userId: string,
): Promise<typeof member.$inferSelect | undefined> {
  const rows = await db
    .select()
    .from(member)
    .where(and(eq(member.organizationId, organizationId), eq(member.userId, userId)))
    .limit(1);
  return rows[0];
}

/** The workspace's membership row for this person, or undefined. */
export async function findMemberByEmail(
  db: AnyDb,
  organizationId: string,
  email: string,
): Promise<MemberWithUser | undefined> {
  const rows = await db
    .select({
      memberId: member.id,
      role: member.role,
      jobTitle: member.jobTitle,
      userId: user.id,
      name: user.name,
      email: user.email,
      joinedAt: member.createdAt,
    })
    .from(member)
    .innerJoin(user, memberUserJoin)
    .where(
      and(eq(member.organizationId, organizationId), sql`lower(${user.email}) = lower(${email})`),
    );
  return rows[0];
}

/** How many seats are in use: the member count (W-68's membersInUse). */
export async function countMembers(db: AnyDb, organizationId: string): Promise<number> {
  const rows = await db
    .select({ id: member.id })
    .from(member)
    .where(eq(member.organizationId, organizationId));
  return rows.length;
}

export async function findUserByEmail(
  db: AnyDb,
  email: string,
): Promise<{ id: string; name: string; email: string } | undefined> {
  const rows = await db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(sql`lower(${user.email}) = lower(${email})`);
  return rows[0];
}

/**
 * Magic-link sign-in creates the user row with an empty name; this fills it
 * from the local part of the address so the roster has a name to show.
 */
export async function backfillUserName(db: AnyDb, userId: string, email: string): Promise<void> {
  await db
    .update(user)
    .set({ name: email.split('@')[0] ?? email })
    .where(eq(user.id, userId));
}

/** Creates the invitee's user row when no sign-in has made one yet. */
export async function insertInviteeUser(db: AnyDb, email: string): Promise<string> {
  const inserted = await db
    .insert(user)
    .values({
      id: randomUUID(),
      name: email.split('@')[0] ?? email,
      email,
      emailVerified: true,
    })
    .returning();
  const row = inserted[0];
  if (!row) {
    throw new Error('Invitee user insert returned no row');
  }
  return row.id;
}

/**
 * The single-write invitation insert. The id is the caller's when given —
 * the send-first flow mints it before the email so the link and the row
 * name the same invitation (T-2).
 */
export async function insertInvitation(
  db: AnyDb,
  input: Omit<NewInvitation, 'id'> & { id?: string },
): Promise<InvitationRow> {
  const { id = randomUUID(), ...rest } = input;
  const inserted = await db
    .insert(invitation)
    .values({ ...rest, id })
    .returning();
  const row = inserted[0];
  if (!row) {
    throw new Error('Invitation insert returned no row');
  }
  return row;
}

/** The single-use flip: only a row still pending is updated. */
export async function markInvitationAccepted(
  db: AnyDb,
  invitationId: string,
): Promise<InvitationRow | undefined> {
  const updated = await db
    .update(invitation)
    .set({ status: 'accepted' })
    .where(and(eq(invitation.id, invitationId), eq(invitation.status, 'pending')))
    .returning();
  return updated[0];
}

/**
 * The owner's revoke (the owner-revokes-invite action, decision 0030):
 * the row is deleted outright — the join
 * route keys off the row's existence, so deleting it makes the accept link
 * dead in the same stroke. Scoped to the workspace and to a row still
 * pending, so a revoke cannot eat an accepted invitation's audit trail.
 */
export async function deletePendingInvitation(
  db: AnyDb,
  organizationId: string,
  invitationId: string,
): Promise<boolean> {
  const deleted = await db
    .delete(invitation)
    .where(
      and(
        eq(invitation.id, invitationId),
        eq(invitation.organizationId, organizationId),
        eq(invitation.status, 'pending'),
      ),
    )
    .returning();
  return deleted.length > 0;
}

export async function insertMember(db: AnyDb, input: Omit<NewMember, 'id'>): Promise<MemberRow> {
  const inserted = await db
    .insert(member)
    .values({ ...input, id: randomUUID() })
    .returning();
  const row = inserted[0];
  if (!row) {
    throw new Error('Member insert returned no row');
  }
  return row;
}

/** How many owners the workspace has — the last-owner guard's read. */
export async function countOwners(db: AnyDb, organizationId: string): Promise<number> {
  const rows = await db
    .select({ id: member.id })
    .from(member)
    .where(and(eq(member.organizationId, organizationId), eq(member.role, 'owner')));
  return rows.length;
}

/**
 * The removal write (the owner-removes action, decision 0030): the
 * member row and — the same stroke —
 * every session the person holds. Sessions are read from the database on
 * every request (src/auth/index.ts, no cookie cache), so a deleted row is
 * a signed-out browser on the very next request: revocation is instant.
 * The user and account rows are untouched — they are identity, not
 * membership (the person may hold an account with no membership).
 *
 * When `audit` is given, the security event (issue #331) commits inside
 * this same transaction: a removal that fails to record never lands.
 */
export async function removeMemberRow(
  db: AnyDb,
  organizationId: string,
  memberId: string,
  audit?: Omit<NewSecurityEventInput, 'organizationId'>,
): Promise<void> {
  await db.transaction(async (tx) => {
    const rows = await tx
      .select({ userId: member.userId })
      .from(member)
      .where(and(eq(member.id, memberId), eq(member.organizationId, organizationId)));
    const row = rows[0];
    if (!row) return;
    await tx.delete(session).where(eq(session.userId, row.userId));
    await tx
      .delete(member)
      .where(and(eq(member.id, memberId), eq(member.organizationId, organizationId)));
    if (audit) {
      await recordSecurityEvent(tx, { ...audit, organizationId });
    }
  });
}

/**
 * The role change write (the owner-changes-role action, decision 0030):
 * one scoped update. The last-owner
 * guard runs in the service before this write — the query layer stays
 * guard-free, matching the repo's layering.
 */
export async function updateMemberRoleRow(
  db: AnyDb,
  organizationId: string,
  memberId: string,
  role: 'member' | 'owner',
): Promise<void> {
  await db
    .update(member)
    .set({ role })
    .where(and(eq(member.id, memberId), eq(member.organizationId, organizationId)));
}

/** The member row the team service's guards read, scoped to the workspace. */
export async function findMemberById(
  db: AnyDb,
  organizationId: string,
  memberId: string,
): Promise<MemberRow | undefined> {
  const rows = await db
    .select()
    .from(member)
    .where(and(eq(member.id, memberId), eq(member.organizationId, organizationId)))
    .limit(1);
  return rows[0];
}

/** The person's name behind a member row, for the security log's detail lines (issue #331). */
export async function findMemberPersonName(
  db: AnyDb,
  organizationId: string,
  userId: string,
): Promise<string | null> {
  const rows = await db
    .select({ name: user.name })
    .from(member)
    .innerJoin(user, memberUserJoin)
    .where(and(eq(member.organizationId, organizationId), eq(member.userId, userId)))
    .limit(1);
  return rows[0]?.name ?? null;
}
