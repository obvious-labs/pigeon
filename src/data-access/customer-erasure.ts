/**
 * The customer erasure act (issue #332): an owner deletes a customer and
 * every conversation that customer had with the workspace. The schema's
 * own cascades take the messages, drafts, facts, decisions, handoffs,
 * loop-ins, activity lines, flock memberships and return-flight notes;
 * this layer owns the org-scoped read and the one destructive write.
 */
import { and, eq, inArray } from 'drizzle-orm';

import { conversation, customer } from '@/db/schema';
import { recordSecurityEvent, type NewSecurityEventInput } from './security-events';
import type { AnyDb } from './types';

/**
 * The customer's conversation ids in this workspace, any status. The
 * erasure uses the list for the audit detail's count and the delete.
 */
export async function listCustomerConversationIds(
  db: AnyDb,
  organizationId: string,
  customerId: string,
): Promise<string[]> {
  const rows = await db
    .select({ id: conversation.id })
    .from(conversation)
    .where(
      and(eq(conversation.organizationId, organizationId), eq(conversation.customerId, customerId)),
    );
  return rows.map((row) => row.id);
}

/**
 * The erasure write: the conversations first (conversation.customerId is
 * restrict, so the customer row cannot go while they exist), then the
 * customer row, then the security event (issue #331), all in one
 * transaction. Every delete is org-scoped, so a foreign customer id
 * deletes nothing. Returns false when the customer row was not this
 * workspace's to delete.
 */
export async function deleteCustomerAndConversations(
  db: AnyDb,
  input: {
    organizationId: string;
    customerId: string;
    audit: Omit<NewSecurityEventInput, 'organizationId'>;
  },
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const ids = await listCustomerConversationIds(tx, input.organizationId, input.customerId);
    if (ids.length > 0) {
      await tx.delete(conversation).where(inArray(conversation.id, ids));
    }
    const deleted = await tx
      .delete(customer)
      .where(
        and(eq(customer.organizationId, input.organizationId), eq(customer.id, input.customerId)),
      )
      .returning();
    if (deleted.length === 0) {
      return false;
    }
    await recordSecurityEvent(tx, { ...input.audit, organizationId: input.organizationId });
    return true;
  });
}
