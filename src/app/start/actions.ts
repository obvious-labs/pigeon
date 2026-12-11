'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { requireAuthSession } from '@/auth/session';
import { ensureWorkspaceForUser } from '@/auth/workspace';
import { actionFail, actionOk, type ActionResult } from '@/core/shared/action-result';
import { WORKSPACE_NAME_ERROR } from '@/core/shared/text';
import {
  deleteAccountWithoutWorkspace,
  DELETE_ACCOUNT_EMAIL_MISMATCH,
  soleOwnerRefusal,
} from '@/core/account/deletion';
import { getWorkspaceIdForUser } from '@/core/workspace';
import { getDb } from '@/db';

/**
 * The /start create-or-join screen's action (S-3, the re-walk's F-B): the
 * one place in the product that creates a workspace. The layout and every
 * app page resolve a workspace or route here; nothing auto-creates one.
 * The name the person types becomes the workspace's name; the empty or
 * overlong field is refused with the field's own sentence before any write.
 */
const WorkspaceNameInput = z.string().trim().min(1).max(60);

export async function createFirstWorkspaceAction(
  typedName: string,
): Promise<ActionResult<{ url: string }>> {
  const parsed = WorkspaceNameInput.safeParse(typedName);
  if (!parsed.success) {
    return actionFail(WORKSPACE_NAME_ERROR);
  }
  const session = await requireAuthSession();
  const db = getDb();
  // The pinned creation edge is the whole F-B fix: this action is the only
  // production caller of ensureWorkspaceForUser (the boundaries guard test
  // pins that). A person who belongs to a workspace already gets the
  // untouched existing one back, so a double submit (or a stale screen)
  // can never mint a second workspace — the first workspace is the one
  // they create; no extras.
  const existingId = await getWorkspaceIdForUser(db, session.user.id);
  if (existingId) {
    return actionOk({ url: '/inbox/all' });
  }
  await ensureWorkspaceForUser(
    db,
    { id: session.user.id, email: session.user.email },
    {
      workspaceName: parsed.data,
    },
  );
  revalidatePath('/', 'layout');
  return actionOk({ url: '/onboarding' });
}

/** The deletion form's value domain, parsed at the edge (F-G). */
const TypedConfirmationInput = z.string().min(1, 'Type your email address to confirm');

/**
 * The /start screen's account deletion (F-G): the reachable act for the
 * person who holds no workspace, whose settings routes all redirect back
 * here. A thin edge like its sibling actions: the typed confirmation is
 * checked for shape here and for truth in the deletion core, which
 * matches it against the database's own record of the account's email
 * and re-runs the sole-ownership gate, so a stale screen can never act
 * behind a refusal. On success the session row is gone; the client
 * navigates home, where the signed-out root redirects to sign-in.
 */
export async function deleteWorkspacelessAccountAction(input: {
  typedEmail: string;
}): Promise<ActionResult<null>> {
  const parsed = TypedConfirmationInput.safeParse(input.typedEmail);
  if (!parsed.success) {
    return actionFail(parsed.error.issues[0]?.message ?? DELETE_ACCOUNT_EMAIL_MISMATCH);
  }
  const session = await requireAuthSession();
  const db = getDb();
  const result = await deleteAccountWithoutWorkspace(db, {
    userId: session.user.id,
    typedEmail: parsed.data,
  });
  if (!result.ok) {
    if (result.code === 'sole_owner') {
      return actionFail(soleOwnerRefusal(result.workspaceName));
    }
    return actionFail(DELETE_ACCOUNT_EMAIL_MISMATCH);
  }
  return actionOk(null);
}
