/**
 * Workspace and role helpers (OD4-06): the one preamble every signed-in
 * edge used to hand-roll — session → db → workspace → member — plus the
 * refusals billing and the seat lockout need. Every edge resolves the
 * workspace server-side here; the client never supplies an organization id.
 */
import { requireAuthSession, readAuthSession } from '@/auth/session';
import { OVER_FLEDGLING_SEATS } from '@/core/billing/seats';
import { isMemberLockedOut } from '@/core/billing/state-machine';
import { WorkspaceMissingError, resolveWorkspaceId } from '@/core/workspace';
import { findMemberByUser, listMembersWithUsers } from '@/data-access/team';
import { getSubscription } from '@/data-access/billing';
import type { AnyDb } from '@/data-access/types';
import type { member } from '@/db/schema';
import { getDb } from '@/db';

/** The member row of the signed-in person, as the edges and checks read it. */
export type WorkspaceMember = typeof member.$inferSelect;

/** Everything a signed-in edge needs to act inside its own workspace. */
export interface WorkspaceContext {
  db: AnyDb;
  organizationId: string;
  userId: string;
  member: WorkspaceMember;
}

/** The API edge's alternative to a thrown error: a ready 401 response. */
export type ApiWorkspaceContext =
  | { ok: true; context: WorkspaceContext }
  | { ok: false; response: Response };

/** A member whose role does not meet the edge's requirement. */
export class RoleRefusedError extends Error {
  constructor(userId: string, role: string) {
    super(`person ${userId} does not hold the ${role} role this edge requires`);
    this.name = 'RoleRefusedError';
  }
}

/** A member over Fledgling's 2 seats after a downgrade (W-71). */
export class SeatLockedError extends Error {
  constructor() {
    super(OVER_FLEDGLING_SEATS);
    this.name = 'SeatLockedError';
  }
}

/**
 * The signed-in edge's preamble, once: the session (redirecting a signed-out
 * visitor to /sign-in), the workspace (throwing the setup flow's own error
 * when none exists) and the person's member row in it.
 */
export async function requireWorkspaceContext(): Promise<WorkspaceContext> {
  const session = await requireAuthSession();
  return workspaceContext(session);
}

/**
 * The same context for API edges whose clients parse JSON only: a signed-out
 * caller gets the 401 response instead of an HTML redirect (W-20's poller).
 * A signed-in person with no workspace is not a 401 — that is a broken
 * account, so the missing-workspace error still throws.
 */
export async function requireWorkspaceContextForApi(): Promise<ApiWorkspaceContext> {
  const session = await readAuthSession();
  if (!session) {
    return {
      ok: false,
      response: Response.json({ error: 'signed_out' }, { status: 401 }),
    };
  }
  return { ok: true, context: await workspaceContext(session) };
}

/** The context behind a session the two entry helpers have already read. */
async function workspaceContext(
  session: NonNullable<Awaited<ReturnType<typeof readAuthSession>>>,
): Promise<WorkspaceContext> {
  const db = await getDb();
  const organizationId = await resolveWorkspaceId(db, session.user.id);
  const member = await findMemberByUser(db, organizationId, session.user.id);
  if (!member) {
    // A session whose user has no member row in its own workspace is a
    // half-finished account; the setup edges own that state.
    throw new WorkspaceMissingError(session.user.id);
  }
  return { db, organizationId, userId: session.user.id, member };
}

/**
 * The one role gate (W-76): an edge that only the named role may call.
 * Throws rather than redirecting — the edge decides where a refusal sends
 * the person, and the API edges need an error, not a page.
 */
export async function requireRole(
  context: WorkspaceContext,
  role: string,
): Promise<void> {
  if (context.member.role !== role) {
    throw new RoleRefusedError(context.userId, role);
  }
}

/**
 * The seat lockout's edge (W-71): after a downgrade to Fledgling only the
 * owner and the person who joined first may reply or change settings. Paid
 * plans have no locked-out seats. Without an owner row the rule cannot name
 * the seats it keeps, so the check stands down rather than brick the
 * workspace's writes.
 */
export async function requireWritableSeat(context: WorkspaceContext): Promise<void> {
  const subscription = await getSubscription(context.db, context.organizationId);
  if ((subscription?.plan ?? 'fledgling') !== 'fledgling') {
    return;
  }
  const members = await listMembersWithUsers(context.db, context.organizationId);
  const owner = members.find((candidate) => candidate.role === 'owner');
  if (!owner) {
    return;
  }
  // listMembersWithUsers renames the member row's createdAt to joinedAt;
  // the lockout rule reads the state-machine's own member shape.
  const seats = members.map((row) => ({
    userId: row.userId,
    role: row.role,
    createdAt: row.joinedAt,
  }));
  if (isMemberLockedOut(seats, owner.userId, context.userId)) {
    throw new SeatLockedError();
  }
}
