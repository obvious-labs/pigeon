/** Workspace-membership data access: which workspace a person belongs to. */
import { and, eq } from 'drizzle-orm';

import { member, organization, user } from '@/db/schema';
import { memberUserJoin } from './scoping';
import type { OrganizationRow } from './setup';
import type { AnyDb } from './types';

/**
 * The one workspace the person belongs to, or undefined when none (W-10).
 * When a user carries more than one member row (the seed adds a second
 * membership), every resolver must pick the same workspace — the shell's
 * rule, oldest organization first — or the billing page shows one
 * workspace's numbers while the header shows another's (W-76).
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
    .orderBy(organization.createdAt)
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
