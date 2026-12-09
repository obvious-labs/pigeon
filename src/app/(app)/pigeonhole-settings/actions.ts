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
import { SUGGESTION_DESCRIPTION, SUGGESTION_NAME } from '@/core/ami/suggest';
import { liveVerdict } from '@/core/ami/sandbox';
import { defaultAmiModel } from '@/core/conversations/visitor';
import { featureRequestOwnerId, listPigeonholes } from '@/data-access/setup';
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

/**
 * The suggestion banner's "Add it" edge (W-47): creates Partnerships with
 * the prototype's description, owned by the Feature request hole's owner
 * (the teammate the suggestion names), starting at Draft only.
 */
export async function addSuggestedPigeonholeAction(): Promise<SettingsActionResult> {
  const session = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, session.user.id);
  const ownerId = await featureRequestOwnerId(db, organizationId);
  try {
    await addPigeonhole(db, {
      organizationId,
      name: SUGGESTION_NAME,
      description: SUGGESTION_DESCRIPTION,
      goesTo: ownerId,
      userId: session.user.id,
    });
  } catch (error) {
    if (error instanceof PigeonholeNameTakenError) {
      // Another visitor added the hole between render and click; the
      // banner's own predicate hides it on the next render.
      return {};
    }
    throw error;
  }
  revalidatePath('/pigeonhole-settings');
  revalidatePath('/ami');
  revalidatePath('/inbox/all');
  return {};
}

/** The sorting sandbox's live sort (W-48): the workspace's own Ami model. */
export async function trySortingAction(
  text: string,
): Promise<{ holeName: string; why: string; next: string }> {
  const session = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, session.user.id);
  const [model, holes] = await Promise.all([
    defaultAmiModel(db, organizationId),
    listPigeonholes(db, organizationId),
  ]);
  const outcome = await model.sort({ conversationId: 'sandbox', text });
  const hole = holes.find((candidate) => candidate.id === outcome.pigeonholeId);
  if (!hole) {
    throw new Error(`Ami sorted into an unknown pigeonhole: ${outcome.pigeonholeId}`);
  }
  return liveVerdict(hole.name, outcome.confidence, hole.autonomy);
}
