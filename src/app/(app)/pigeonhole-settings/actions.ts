'use server';

/**
 * The pigeonhole-settings and rename server actions (T6, W-45..W-49): thin
 * edges that resolve the workspace from the session, call one domain
 * function, and let the page re-derive its state from the rows. Domain
 * errors cross as plain result objects the dialogs draw (Q-5's words).
 */
import { revalidatePath } from 'next/cache';

import { requireAuthSession } from '@/auth/session';
import {
  addPigeonhole,
  editPigeonhole,
  PigeonholeNameTakenError,
  renameWorkspace,
  WorkspaceNameEmptyError,
} from '@/core/ami/settings';
import { getDb } from '@/db';
import { resolveWorkspaceId } from '@/core/workspace';

/** The result a dialog draws: either nothing or one error line. */
export interface SettingsActionResult {
  error?: string;
}

export async function addPigeonholeAction(input: {
  name: string;
  description: string;
  goesTo: string | null;
}): Promise<SettingsActionResult> {
  const session = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, session.user.id);
  try {
    await addPigeonhole(db, {
      organizationId,
      name: input.name,
      description: input.description,
      goesTo: input.goesTo,
      userId: session.user.id,
    });
  } catch (error) {
    if (error instanceof PigeonholeNameTakenError) {
      return { error: error.message };
    }
    throw error;
  }
  revalidatePath('/pigeonhole-settings');
  revalidatePath('/ami');
  revalidatePath('/inbox/all');
  return {};
}

export async function editPigeonholeAction(input: {
  pigeonholeId: string;
  name: string;
  description: string;
  goesTo: string | null;
  autonomy: string;
}): Promise<SettingsActionResult> {
  const session = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, session.user.id);
  try {
    await editPigeonhole(db, {
      organizationId,
      pigeonholeId: input.pigeonholeId,
      name: input.name,
      description: input.description,
      goesTo: input.goesTo,
      autonomy: input.autonomy,
      userId: session.user.id,
    });
  } catch (error) {
    if (error instanceof PigeonholeNameTakenError) {
      return { error: error.message };
    }
    throw error;
  }
  revalidatePath('/pigeonhole-settings');
  revalidatePath('/ami');
  revalidatePath('/inbox/all');
  return {};
}

export async function renameWorkspaceAction(name: string): Promise<SettingsActionResult> {
  const session = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, session.user.id);
  try {
    await renameWorkspace(db, { organizationId, name, userId: session.user.id });
  } catch (error) {
    if (error instanceof WorkspaceNameEmptyError) {
      return { error: error.message };
    }
    throw error;
  }
  // Every screen reads the workspace name from the one organization row,
  // so the whole app re-renders with the new name (W-49).
  revalidatePath('/', 'layout');
  return {};
}
