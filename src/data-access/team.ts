/**
 * Team data access: the member and invitation queries the core layer calls.
 * Every function takes `organizationId` and filters on it — scope by
 * construction, never by remembering (AGENTS.md, W-63).
 */
import { randomUUID } from 'node:crypto';

import { and, asc, desc, eq, sql } from 'drizzle-orm';

import { invitation, member, organization, user } from '@/db/schema';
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
    .innerJoin(user, eq(member.userId, user.id))
    .where(eq(member.organizationId, organizationId))
    .orderBy(asc(member.createdAt));
  return rows;
}

/** Pending invitations, oldest first, with the inviter's name. */
export async function listPendingInvitations(
  db: AnyDb,
  organizationId: string,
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
    .where(and(eq(invitation.organizationId, organizationId), eq(invitation.status, 'pending')))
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
    }
  | undefined
> {
  const rows = await db
    .select({
      invitation: invitation,
      workspaceName: organization.name,
      inviterName: user.name,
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
  };
}

/** The workspace row: the team page's name and support address. */
export async function getOrganization(
  db: AnyDb,
  organizationId: string,
): Promise<{ id: string; name: string; supportAddress: string | null } | undefined> {
  const rows = await db
    .select({
      id: organization.id,
      name: organization.name,
      supportAddress: organization.supportAddress,
    })
    .from(organization)
    .where(eq(organization.id, organizationId));
  return rows[0];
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
    .innerJoin(user, eq(member.userId, user.id))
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

export async function insertInvitation(
  db: AnyDb,
  input: Omit<NewInvitation, 'id'>,
): Promise<InvitationRow> {
  const inserted = await db
    .insert(invitation)
    .values({ ...input, id: randomUUID() })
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
