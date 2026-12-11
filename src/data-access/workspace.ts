/** Workspace-membership data access: which workspace a person belongs to. */
import { and, eq } from 'drizzle-orm';

import { signInPolicy, member, organization, user } from '@/db/schema';
import { memberUserJoin, newestMembershipFirst } from './scoping';
import { recordSecurityEvent } from './security-events';
import type { OrganizationRow } from './setup';
import type { AnyDb } from './types';

/**
 * The person's workspace (W-10): newest membership wins (decision 0020) — the workspace whose invite they accepted last. When a user carries
 * more than one member row, every resolver must pick the same workspace —
 * the shell's rule, `newestMembershipFirst` from scoping.ts — or the billing
 * page shows one workspace's numbers while the header shows another's (W-76).
 */
export async function getWorkspaceIdForUser(
  db: AnyDb,
  userId: string,
): Promise<string | undefined> {
  const rows = await db
    .select({ organizationId: member.organizationId })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(eq(member.userId, userId))
    .orderBy(...newestMembershipFirst())
    .limit(1);
  return rows[0]?.organizationId;
}

/** The workspace row by id, undefined when the id is another workspace's. */
export async function getOrganization(
  db: AnyDb,
  organizationId: string,
): Promise<OrganizationRow | undefined> {
  const rows = await db
    .select()
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  return rows[0];
}

/**
 * The workspace's sign-in policy (issue #330), written only by the
 * owner-gated action: an upsert into the policy table. No row (or a
 * cleared one) means any sign-in method works; 'google' makes the
 * magic-link doors refuse for every member.
 */
export async function setRequiredSignInMethod(
  db: AnyDb,
  input: { organizationId: string; method: 'google' | null },
  /** The security event (issue #331), committed inside the same transaction. */
  audit?: { action: string; detail: string; actorUserId: string | null },
): Promise<void> {
  await db.transaction(async (tx) => {
    if (input.method === null) {
      await tx.delete(signInPolicy).where(eq(signInPolicy.organizationId, input.organizationId));
    } else {
      const existing = await tx
        .select({ id: signInPolicy.id })
        .from(signInPolicy)
        .where(eq(signInPolicy.organizationId, input.organizationId))
        .limit(1);
      if (existing[0]) {
        await tx
          .update(signInPolicy)
          .set({ method: input.method })
          .where(eq(signInPolicy.organizationId, input.organizationId));
      } else {
        await tx.insert(signInPolicy).values({
          id: `policy-${input.organizationId.slice(0, 8)}-${Date.now().toString(36)}`,
          organizationId: input.organizationId,
          method: input.method,
        });
      }
    }
    // The policy write and its security log line (issue #331) commit
    // together: a change that fails to record never lands.
    if (audit) {
      await recordSecurityEvent(tx, {
        organizationId: input.organizationId,
        action: audit.action,
        detail: audit.detail,
        actorUserId: audit.actorUserId,
      });
    }
  });
}

/**
 * The workspace's required sign-in method (issue #330), read through the
 * policy table: undefined when no policy row exists.
 */
export async function getRequiredSignInMethod(
  db: AnyDb,
  organizationId: string,
): Promise<'google' | undefined> {
  const rows = await db
    .select({ method: signInPolicy.method })
    .from(signInPolicy)
    .where(eq(signInPolicy.organizationId, organizationId))
    .limit(1);
  return rows[0]?.method === 'google' ? 'google' : undefined;
}

/**
 * The workspace's owner member and user, for the receipt's addressee and
 * the invoice's "billed to" (W-73, W-76). Undefined when the roster has
 * no owner yet (a workspace still being set up).
 */
export async function getOrganizationOwner(
  db: AnyDb,
  organizationId: string,
): Promise<{ userId: string; email: string; workspaceName: string } | undefined> {
  const rows = await db
    .select({ userId: user.id, email: user.email, workspaceName: organization.name })
    .from(member)
    .innerJoin(user, memberUserJoin)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(and(eq(member.organizationId, organizationId), eq(member.role, 'owner')))
    .limit(1);
  return rows[0];
}
