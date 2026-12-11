/**
 * The workspace's own deletion (issue #332): one transaction that writes
 * the deletion event through the #331 recorder, then removes the
 * organization row. Every workspace-scoped foreign key in the schema is
 * `cascade` (members, invitations, the sign-in policy, the billing rows,
 * the connectors with their credentials, the flocks, the customers, the
 * conversations with their messages and drafts, the Ami configuration,
 * the security log itself), so the one delete does the whole job and the
 * database, not a table walk, owns the graph.
 */
import { eq } from 'drizzle-orm';

import { organization } from '@/db/schema';
import { recordSecurityEvent, type NewSecurityEventInput } from './security-events';
import type { AnyDb } from './types';

/**
 * The workspace's deletion: the `workspace_deleted` event goes through
 * the recorder first, then the organization row goes and its foreign
 * keys do the work. The event's row cascades away with the log it lives
 * in — the workspace's log lives and dies with the workspace — so the
 * recorder's role here is the vocabulary gate and the atomicity promise:
 * a workspace is never deleted without its event passing the recorder,
 * and a failed event recording rolls the whole deletion back.
 */
export async function deleteWorkspaceRow(
  db: AnyDb,
  input: {
    organizationId: string;
    audit: Omit<NewSecurityEventInput, 'organizationId'>;
  },
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const existing = await tx
      .select({ id: organization.id })
      .from(organization)
      .where(eq(organization.id, input.organizationId))
      .limit(1);
    if (existing.length === 0) {
      return false;
    }
    await recordSecurityEvent(tx, { ...input.audit, organizationId: input.organizationId });
    const deleted = await tx
      .delete(organization)
      .where(eq(organization.id, input.organizationId))
      .returning();
    return deleted.length > 0;
  });
}
