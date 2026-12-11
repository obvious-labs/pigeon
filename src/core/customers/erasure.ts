/**
 * The customer erasure service (issue #332): the owner's typed-name
 * confirmation gate and the one destructive call. The gate's words live
 * here so the dialog and the server check draw the same sentences; the
 * match itself is exact and case-sensitive, the server's check is the
 * gate and the client's is a courtesy.
 */
import { getCustomer } from '@/data-access/customers';
import {
  deleteCustomerAndConversations,
  listCustomerConversationIds,
} from '@/data-access/customer-erasure';
import type { AnyDb } from '@/data-access/types';

import { customerErasedDetail } from '@/core/security/events';

/** The dialog's title: the customer's name, so the act names its subject. */
export function eraseCustomerTitle(name: string): string {
  return `Erase ${name}?`;
}

/** The dialog's body: what goes, what does not, the one way out. */
export function eraseCustomerWords(name: string, conversations: number): string {
  const count =
    conversations === 1
      ? `the 1 conversation ${name} has had with this workspace`
      : `every conversation ${name} has had with this workspace (${conversations} in all)`;
  return (
    `This permanently erases ${count}: the messages, the drafts, the notes ` +
    `and the record of who did what. Their account with your product is ` +
    `not touched, and nothing is sent to them. There is no way back.`
  );
}

/** The field label: the typed confirmation's instruction. */
export function eraseCustomerFieldLabel(name: string): string {
  return `Type "${name}" to confirm`;
}

/** The confirm button's words. */
export const ERASE_CUSTOMER_CONFIRM = 'Erase everything';

/** The mismatch refusal: nothing was erased, said plainly. */
export const ERASE_CUSTOMER_MISMATCH = 'The name does not match. Nothing was erased.';

/**
 * The typed name must match the customer's display name exactly,
 * character for character. A trimmed-but-case-sensitive comparison: the
 * trim forgives a stray space around a paste, nothing else.
 */
export function customerNameMatches(typed: string, stored: string): boolean {
  return typed.trim() === stored;
}

export type EraseCustomerResult =
  { ok: true; conversationsErased: number } | { ok: false; code: 'not_found' | 'name_mismatch' };

/**
 * The owner's erasure: the confirmation gate, then the destructive write
 * with its security event (issue #331) in the same transaction. A
 * customer the workspace does not hold, and a name that does not match,
 * both refuse without deleting anything.
 */
export async function eraseCustomer(
  db: AnyDb,
  input: { organizationId: string; customerId: string; typedName: string; actorUserId: string },
): Promise<EraseCustomerResult> {
  const customerRow = await getCustomer(db, input.organizationId, input.customerId);
  if (!customerRow) {
    return { ok: false, code: 'not_found' };
  }
  if (!customerNameMatches(input.typedName, customerRow.name)) {
    return { ok: false, code: 'name_mismatch' };
  }
  const ids = await listCustomerConversationIds(db, input.organizationId, input.customerId);
  const erased = await deleteCustomerAndConversations(db, {
    organizationId: input.organizationId,
    customerId: input.customerId,
    audit: {
      action: 'customer_erased',
      detail: customerErasedDetail(customerRow.name, ids.length),
      actorUserId: input.actorUserId,
    },
  });
  if (!erased) {
    return { ok: false, code: 'not_found' };
  }
  return { ok: true, conversationsErased: ids.length };
}
