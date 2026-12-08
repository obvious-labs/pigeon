/** Workspace-membership data access: which workspace a person belongs to. */
import { eq } from 'drizzle-orm';

import { member } from '@/db/schema';
import type { AnyDb } from './types';

/** The one workspace the person belongs to, or undefined when none (W-10). */
export async function getWorkspaceIdForUser(
  db: AnyDb,
  userId: string,
): Promise<string | undefined> {
  const rows = await db
    .select({ organizationId: member.organizationId })
    .from(member)
    .where(eq(member.userId, userId))
    .limit(1);
  return rows[0]?.organizationId;
}
