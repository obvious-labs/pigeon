'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { requireAuthSession } from '@/auth/session';
import { ensureWorkspaceForUser } from '@/auth/workspace';
import { actionFail, actionOk, type ActionResult } from '@/core/shared/action-result';
import { WORKSPACE_NAME_ERROR } from '@/core/shared/text';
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
