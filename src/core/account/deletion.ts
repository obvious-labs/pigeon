/**
 * The account deletion service (issue #332): the person's own act, gated
 * on sole ownership and confirmed by typing the workspace's name. The
 * words live here so the dialog and the server check draw the same
 * sentences, the way the customer erasure gate does. The typed
 * confirmation is the workspace's name because that is the thing whose
 * stewardship the refusal protects.
 */
import { findSoleOwnership, deleteMyAccount, listMyMemberships } from '@/data-access/account';
import { getOrganization } from '@/data-access/workspace';
import { user } from '@/db/schema';
import { eq } from 'drizzle-orm';
import type { AnyDb } from '@/data-access/types';

import { accountDeletedDetail } from '@/core/security/events';

/**
 * The refusal when the person is a workspace's only owner. The remedy is
 * the true one (the re-walk's F-A): ownership moves on the Team screen, by
 * inviting a teammate with the owner role or making an existing member an
 * owner. The workspace named is the one holding the blocking ownership
 * (F-D), which is not always the workspace the person is signed into.
 */
export function soleOwnerRefusal(workspaceName: string): string {
  return (
    `You are the only owner of ${workspaceName}. Invite a teammate with the ` +
    `owner role or make an existing member an owner from the Team screen, ` +
    `then delete your account.`
  );
}

/**
 * The workspace whose name the deletion card draws (the re-walk's F-D):
 * the blocking one when the gate refuses over a sole ownership in another
 * workspace, the signed-into one otherwise. Naming the current workspace
 * for a refusal caused elsewhere sent the person hunting a role they do
 * not hold in the workspace they are in.
 */
export function refusalWorkspaceId(
  soleOwnerOrganizationId: string | undefined,
  currentOrganizationId: string,
): string {
  return soleOwnerOrganizationId ?? currentOrganizationId;
}

/** The dialog's title. */
export function deleteAccountTitle(): string {
  return 'Delete your account?';
}

/** The dialog's body: what goes, what survives, the one way out. */
export function deleteAccountWords(workspaceName: string, workspaceCount: number): string {
  const scope =
    workspaceCount === 1
      ? `You are leaving ${workspaceName}.`
      : `You are leaving every workspace you belong to (${workspaceCount} in all), starting with ${workspaceName}.`;
  return (
    `${scope} Your sign-in, your sessions and your membership go with it. ` +
    `Your name stops appearing beside messages you sent, and a seat frees. ` +
    `The conversations themselves stay with the workspace. There is no way back.`
  );
}

/** The field label: the typed confirmation's instruction. */
export function deleteAccountFieldLabel(workspaceName: string): string {
  return `Type "${workspaceName}" to confirm`;
}

/** The confirm button's words. */
export const DELETE_ACCOUNT_CONFIRM = 'Delete my account';

/** The mismatch refusal: nothing was deleted, said plainly. */
export const DELETE_ACCOUNT_MISMATCH =
  'The name does not match. Nothing was deleted, and you are still signed in.';

/**
 * The typed name must match the workspace's name exactly, character for
 * character, the erasure gate's rule: the trim forgives a stray space
 * around a paste, nothing else.
 */
export function workspaceNameMatches(typed: string, stored: string): boolean {
  return typed.trim() === stored;
}

/** The workspace's name, for the gate's refusal and the dialog's words. */
async function workspaceNameFor(db: AnyDb, organizationId: string): Promise<string | undefined> {
  const workspace = await getOrganization(db, organizationId);
  return workspace?.name;
}

/** The person's email, for the log line that survives their row. */
async function emailFor(db: AnyDb, userId: string): Promise<string | undefined> {
  const rows = await db
    .select({ email: user.email })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  return rows[0]?.email;
}

export type DeleteAccountResult =
  | { ok: true }
  | { ok: false; code: 'sole_owner'; workspaceName: string }
  | { ok: false; code: 'name_mismatch' };

/**
 * The gate behind account deletion, re-exported through core (issue
 * #332): the page reads it to decide whether the act can render; the
 * action re-checks it before deleting. Undefined when no workspace
 * holds this person as its only owner.
 */
export function soleOwnerOrganizationId(db: AnyDb, userId: string): Promise<string | undefined> {
  return findSoleOwnership(db, userId);
}

/** The person's workspace memberships, re-exported through core. */
export function myMemberships(db: AnyDb, userId: string) {
  return listMyMemberships(db, userId);
}

/**
 * The person's deletion: the sole-ownership gate, the typed
 * confirmation against the workspace they are signed into, then the
 * destructive write with its security events (issue #331) in the same
 * transaction. A sole owner refuses without deleting anything; a
 * mismatched name refuses the same way.
 */
export async function deleteAccount(
  db: AnyDb,
  input: { userId: string; organizationId: string; typedName: string },
): Promise<DeleteAccountResult> {
  const soleOrganizationId = await findSoleOwnership(db, input.userId);
  if (soleOrganizationId) {
    return {
      ok: false,
      code: 'sole_owner',
      workspaceName: (await workspaceNameFor(db, soleOrganizationId)) ?? 'your workspace',
    };
  }
  const workspace = await getOrganization(db, input.organizationId);
  if (!workspace || !workspaceNameMatches(input.typedName, workspace.name)) {
    return { ok: false, code: 'name_mismatch' };
  }
  const email = await emailFor(db, input.userId);
  if (!email) {
    return { ok: false, code: 'name_mismatch' };
  }
  await deleteMyAccount(db, {
    userId: input.userId,
    audit: {
      action: 'account_deleted',
      detail: accountDeletedDetail(email),
      actorUserId: input.userId,
    },
  });
  return { ok: true };
}
