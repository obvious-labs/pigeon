/**
 * Workspace and role helpers: the one preamble every signed-in
 * edge used to hand-roll — session → db → workspace → member — plus the
 * refusals billing and the seat lockout need. Every edge resolves the
 * workspace server-side here; the client never supplies an organization id.
 */
import { cache } from 'react';

import { requireAuthSession, readAuthSession } from '@/auth/session';
import { OVER_FLEDGLING_SEATS } from '@/core/billing/seats';
import { isMemberLockedOut } from '@/core/billing/state-machine';
import { WorkspaceMissingError, resolveWorkspaceId } from '@/core/workspace';
import { findMemberByUser, listMembersWithUsers } from '@/data-access/team';
import { getWorkspaceIdForUser } from '@/data-access/workspace';
import { getSubscription } from '@/data-access/billing';
import { ensureWorkspaceForUser as ensureWorkspaceForUserUncached } from '@/core/setup/service';
import type { AnyDb } from '@/data-access/types';
import type { member } from '@/db/schema';
import { getDb } from '@/db';

/** The member row of the signed-in person, as the edges and checks read it. */
type WorkspaceMember = typeof member.$inferSelect;

/** Everything a signed-in edge needs to act inside its own workspace. */
export interface WorkspaceContext {
  db: AnyDb;
  organizationId: string;
  userId: string;
  member: WorkspaceMember;
}

/** The API edge's alternative to a thrown error: a ready 401 response. */
export type ApiWorkspaceContext =
  { ok: true; context: WorkspaceContext } | { ok: false; response: Response };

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
 *
 * Wrapped in cache(): the layout and the page — or several leaves
 * on one screen — share the one resolution per request, so the S-1 parallel
 * render resolves once and the create-on-miss runs at most once per request.
 * Outside a server render (route handlers, tests) cache() calls straight
 * through.
 */
export const requireWorkspaceContext = cache(
  async function requireWorkspaceContext(): Promise<WorkspaceContext> {
    const session = await requireAuthSession();
    return workspaceContext(session, { createOnMiss: true });
  },
);

/**
 * The request-scoped cache() wrapper for setup's workspace bootstrap
 *: the layout and any page that also ensures the workspace share
 * the one resolution per request, and the bootstrap is idempotent — repeated
 * calls with the same person and db hit the same transaction once. The
 * wrapper lives here, not in core, because core stays framework-free (the
 * boundary rule). Outside a server render (route handlers, tests) cache()
 * calls straight through, so tests keep their fresh behavior.
 */
export const ensureWorkspaceForUser = cache(ensureWorkspaceForUserUncached);

/**
 * The same context for API edges whose clients parse JSON only: a signed-out
 * caller gets the 401 response instead of an HTML redirect (W-20's poller).
 * A signed-in person with no workspace is not a 401 — that is a broken
 * account, so the missing-workspace error still throws (no create-on-miss:
 * the API edge renders no page, so the S-1 race does not apply).
 */
export async function requireWorkspaceContextForApi(): Promise<ApiWorkspaceContext> {
  const session = await readAuthSession();
  if (!session) {
    return {
      ok: false,
      response: Response.json({ error: 'signed_out' }, { status: 401 }),
    };
  }
  return { ok: true, context: await workspaceContext(session, { createOnMiss: false }) };
}

/**
 * The context behind a session the two entry helpers have already read.
 *
 * S-1: the app group's layout and its pages render in parallel, so on a
 * truly first sign-in a page's resolve can read before the layout's
 * ensureWorkspaceForUser commits — and the missing-workspace throw escaped
 * to production as an error page on /inbox/all. The page path therefore
 * creates on miss: a session with no workspace runs the idempotent ensure
 * (a no-op when the layout won the race, the full creation otherwise) and
 * resolves again before any failure. The API edge keeps the plain throw —
 * a signed-in person with no workspace there is a broken account, not a
 * page render (requireWorkspaceContextForApi's contract, unchanged).
 */
async function workspaceContext(
  session: NonNullable<Awaited<ReturnType<typeof readAuthSession>>>,
  options: { createOnMiss: boolean },
): Promise<WorkspaceContext> {
  const db = await getDb();
  const organizationId = await resolveWorkspaceIdOnPagePath(
    db,
    session.user.id,
    session,
    options.createOnMiss,
  );
  const member = await findMemberByUser(db, organizationId, session.user.id);
  if (!member) {
    // A session whose user has no member row in its own workspace is a
    // half-finished account; the setup edges own that state.
    throw new WorkspaceMissingError(session.user.id);
  }
  return { db, organizationId, userId: session.user.id, member };
}

/**
 * The page path's resolve, with the S-1 create-on-miss when asked: when no
 * workspace is visible yet, run the idempotent ensure (a no-op when the
 * layout's own ensure won the parallel race, the full creation otherwise)
 * and resolve again. With createOnMiss false — the API edge — a missing
 * workspace throws unresolved. The still-missing throw stays loud either
 * way so a genuinely broken account never renders a silent empty inbox.
 */
async function resolveWorkspaceIdOnPagePath(
  db: AnyDb,
  userId: string,
  session: { user: { id: string; email?: string | null | undefined } },
  createOnMiss: boolean,
): Promise<string> {
  const existing = await getWorkspaceIdForUser(db, userId);
  if (existing) return existing;
  if (!createOnMiss) {
    throw new WorkspaceMissingError(userId);
  }
  await ensureWorkspaceForUser(db, { id: userId, email: session.user.email ?? '' });
  return resolveWorkspaceId(db, userId);
}

/**
 * The one role gate (W-76): an edge that only the named role may call.
 * Throws rather than redirecting — the edge decides where a refusal sends
 * the person, and the API edges need an error, not a page.
 */
export async function requireRole(context: WorkspaceContext, role: string): Promise<void> {
  if (context.member.role !== role) {
    throw new RoleRefusedError(context.userId, role);
  }
}

/**
 * The owner edge's preamble (decision 0031): the one gate mechanism behind
 * every owner-only mutation — the workspace context, the seat lockout, and
 * the one role gate, composed here so no edge hand-rolls a role check.
 * Billing's edges keep their own redirect-on-refusal wrapper (they send the
 * person to the non-owner's view); server-action edges catch the refusal at
 * the action and answer with the designed words in the action's own result
 * (B2) — a thrown RoleRefusedError crossed the boundary and drew a crash
 * screen or silence on the member's page.
 */
export async function requireOwnerContext(): Promise<WorkspaceContext> {
  const context = await requireWorkspaceContext();
  await requireWritableSeat(context);
  await requireRole(context, 'owner');
  return context;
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
