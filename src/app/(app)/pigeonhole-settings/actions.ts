'use server';

/**
 * The pigeonhole-settings and rename server actions (T6, W-45..W-49): thin
 * edges that resolve the workspace from the session, call one domain
 * function, and let the page re-derive its state from the rows. Domain
 * errors cross as plain result objects the dialogs draw (Q-5's words).
 */
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import {
  RoleRefusedError,
  requireOwnerContext,
  requireWorkspaceContext,
  type WorkspaceContext,
} from '@/auth/workspace';
import { NOT_OWNER_REFUSAL } from '@/core/team/service';
import {
  actionFail,
  actionFailLogged,
  actionInputFail,
  actionOk,
  type ActionResult,
} from '@/core/shared/action-result';
import {
  AUTONOMY_LEVELS,
  addPigeonhole,
  editPigeonhole,
  PigeonholeNameTakenError,
  renameWorkspace,
  WorkspaceNameEmptyError,
} from '@/core/ami/settings';
import { setWorkspaceRequiredSignInMethod } from '@/core/workspace';
import { deleteWorkspace, DELETE_WORKSPACE_MISMATCH } from '@/core/workspace/deletion';
import {
  changeRetention,
  RETENTION_MAX_DAYS,
  RETENTION_MIN_DAYS,
} from '@/core/workspace/retention';
import { deliverWorkspaceExport, getExportRequester } from '@/core/workspace/export';
import { SUGGESTION_DESCRIPTION, SUGGESTION_NAME } from '@/core/ami/suggest';
import { liveVerdict } from '@/core/ami/sandbox';
import { defaultAmiModel } from '@/core/conversations/visitor';
import { featureRequestOwnerId, listPigeonholes } from '@/core/setup/data';

/**
 * The owner gate's edge (decision 0031): every settings action that
 * changes the workspace checks the gate first — the workspace's settings
 * belong to its owner. trySortingAction is deliberately ungated: it is the
 * sorting sandbox's preview and writes nothing.
 *
 * A refusal comes back as the action's own failure result (B2): the
 * designed words, logged — a thrown RoleRefusedError crossed the action
 * boundary and vanished into an unhandled rejection, leaving the member's
 * dialog open with nothing on screen (pigeonhole edit and add, the Dec 10
 * member walk). The invite form's edge drew the same conclusion in
 * f45eb83. Any other error — the seat lockout among them — still throws:
 * nothing here swallows it.
 */
async function writableContext(
  event: string,
): Promise<{ ok: true; context: WorkspaceContext } | { ok: false; refusal: ActionResult<never> }> {
  try {
    return { ok: true, context: await requireOwnerContext() };
  } catch (error) {
    if (!(error instanceof RoleRefusedError)) throw error;
    return {
      ok: false,
      refusal: actionFailLogged(NOT_OWNER_REFUSAL, { event, reason: 'not_owner' }),
    };
  }
}

/** The settings forms' value domains, parsed at the edge. */
const HoleNameInput = z.string().min(1).max(80);
const HoleDescriptionInput = z.string().max(2_000);
const HoleGoesToInput = z.string().min(1).nullable();
const WorkspaceNameInput = z.string().min(1).max(80);
const SandboxTextInput = z.string().min(1).max(10_000);

export async function addPigeonholeAction(input: {
  name: string;
  description: string;
  goesTo: string | null;
  /** The level the Autonomy picker shows; omitted means the untouched
   * picker's Draft only default (W-47, Dec 10 decision). */
  autonomy?: string;
}): Promise<ActionResult<null>> {
  const parsed = z
    .object({
      name: HoleNameInput,
      description: HoleDescriptionInput,
      goesTo: HoleGoesToInput,
      // The picker's level, validated against the domain's own enum.
      autonomy: z.enum(AUTONOMY_LEVELS).optional(),
    })
    .safeParse(input);
  if (!parsed.success) return actionInputFail();
  const gate = await writableContext('pigeonhole_add');
  if (!gate.ok) return gate.refusal;
  const { db, organizationId, userId } = gate.context;
  try {
    await addPigeonhole(db, {
      organizationId,
      name: parsed.data.name,
      description: parsed.data.description,
      goesTo: parsed.data.goesTo,
      autonomy: parsed.data.autonomy,
      userId: userId,
    });
  } catch (error) {
    if (error instanceof PigeonholeNameTakenError) {
      return actionFail(error.message);
    }
    throw error;
  }
  revalidatePath('/pigeonhole-settings');
  revalidatePath('/ami');
  revalidatePath('/inbox/all');
  return actionOk(null);
}

export async function editPigeonholeAction(input: {
  pigeonholeId: string;
  name: string;
  description: string;
  goesTo: string | null;
  /** The level to set, or omitted for a reserved hole (its chip is the behavior, A-11). */
  autonomy?: string;
}): Promise<ActionResult<null>> {
  const parsed = z
    .object({
      pigeonholeId: z.string().min(1),
      name: HoleNameInput,
      description: HoleDescriptionInput,
      goesTo: HoleGoesToInput,
      // Optional: a reserved hole's dialog sends no autonomy field, and
      // null skips the level write instead of throwing
      // ReservedAutonomyError at the person (the 500 the production logs
      // showed on Dec 10).
      autonomy: z.string().min(1).optional(),
    })
    .safeParse(input);
  if (!parsed.success) return actionInputFail();
  const gate = await writableContext('pigeonhole_edit');
  if (!gate.ok) return gate.refusal;
  const { db, organizationId, userId } = gate.context;
  try {
    await editPigeonhole(db, {
      organizationId,
      pigeonholeId: parsed.data.pigeonholeId,
      name: parsed.data.name,
      description: parsed.data.description,
      goesTo: parsed.data.goesTo,
      autonomy: parsed.data.autonomy ?? null,
      userId: userId,
    });
  } catch (error) {
    if (error instanceof PigeonholeNameTakenError) {
      return actionFail(error.message);
    }
    throw error;
  }
  revalidatePath('/pigeonhole-settings');
  revalidatePath('/ami');
  revalidatePath('/inbox/all');
  return actionOk(null);
}

export async function renameWorkspaceAction(name: string): Promise<ActionResult<null>> {
  if (!WorkspaceNameInput.safeParse(name).success) return actionInputFail();
  const gate = await writableContext('workspace_rename');
  if (!gate.ok) return gate.refusal;
  const { db, organizationId, userId } = gate.context;
  try {
    await renameWorkspace(db, { organizationId, name, userId: userId });
  } catch (error) {
    if (error instanceof WorkspaceNameEmptyError) {
      return actionFail(error.message);
    }
    throw error;
  }
  // Every screen reads the workspace name from the one organization row,
  // so the whole app re-renders with the new name (W-49).
  revalidatePath('/', 'layout');
  return actionOk(null);
}

/**
 * The workspace's required sign-in method (issue #330): the owner-only
 * edge behind the settings screen's choice. The enforcement itself lives
 * in the auth plugin's two magic-link doors; this action only writes the
 * organization column, through the same requireOwnerContext gate as
 * every other workspace-settings mutation (decision 0031).
 */
export async function setRequiredSignInMethodAction(
  method: 'google' | null,
): Promise<ActionResult<null>> {
  const parsed = z.union([z.literal('google'), z.null()]).safeParse(method);
  if (!parsed.success) return actionInputFail();
  const gate = await writableContext('workspace_sign_in_method');
  if (!gate.ok) return gate.refusal;
  const { db, organizationId, userId } = gate.context;
  await setWorkspaceRequiredSignInMethod(db, {
    organizationId,
    method: parsed.data,
    actorUserId: userId,
  });
  revalidatePath('/', 'layout');
  return actionOk(null);
}

/**
 * The suggestion banner's "Add it" edge (W-47): creates Partnerships with
 * the prototype's description, owned by the Feature request hole's owner
 * (the teammate the suggestion names), starting at Draft only.
 */
export async function addSuggestedPigeonholeAction(): Promise<ActionResult<null>> {
  const gate = await writableContext('pigeonhole_suggestion');
  if (!gate.ok) return gate.refusal;
  const { db, organizationId, userId } = gate.context;
  const ownerId = await featureRequestOwnerId(db, organizationId);
  try {
    await addPigeonhole(db, {
      organizationId,
      name: SUGGESTION_NAME,
      description: SUGGESTION_DESCRIPTION,
      goesTo: ownerId,
      userId: userId,
    });
  } catch (error) {
    if (error instanceof PigeonholeNameTakenError) {
      // Another visitor added the hole between render and click; the
      // banner's own predicate hides it on the next render.
      return actionOk(null);
    }
    throw error;
  }
  revalidatePath('/pigeonhole-settings');
  revalidatePath('/ami');
  revalidatePath('/inbox/all');
  return actionOk(null);
}

/** The sorting sandbox's live sort (W-48): the workspace's own Ami model. */
/**
 * ActionResult exemption (written down): the sandbox panel draws
 * every failure — thrown or not — as its own retry sentence, and the
 * verdict is a three-field read, not a mutation outcome. The Zod gate
 * below still runs.
 */
export async function trySortingAction(
  text: string,
): Promise<{ holeName: string; why: string; next: string }> {
  // Zod first: the sandbox writes nothing, but the model call
  // still costs a round trip — an empty or oversized text is refused here.
  if (!SandboxTextInput.safeParse(text).success) {
    throw new Error('Type a message for Ami to sort, then try again.');
  }
  const { db, organizationId } = await requireWorkspaceContext();
  const [model, holes] = await Promise.all([
    defaultAmiModel(db, organizationId),
    listPigeonholes(db, organizationId),
  ]);
  const outcome = await model.sort({ conversationId: 'sandbox', text });
  const hole = holes.find((candidate) => candidate.id === outcome.pigeonholeId);
  if (!hole) {
    throw new Error(`Ami sorted into an unknown pigeonhole: ${outcome.pigeonholeId}`);
  }
  // CK-12: the why comes from the sort's own reason; a hole routed to
  // nobody draws the no-draft next line instead of an autonomy guide.
  return liveVerdict(hole.name, outcome.confidence, hole.autonomy, outcome.reason, hole.goesTo);
}

/**
 * The workspace export's edge (issue #332): the owner asks for the
 * workspace's data, the core module builds it from the rows and decides
 * the delivery — a small file comes back inline for the browser to
 * download, a large one emails the owner a signed link. Owner-only:
 * the export is everyone's data, and only the owner may carry it out.
 */
export async function exportWorkspaceDataAction(): Promise<
  ActionResult<{ delivery: 'inline'; json: string; filename: string } | { delivery: 'email' }>
> {
  const gate = await writableContext('workspace_export');
  if (!gate.ok) return gate.refusal;
  const { db, organizationId, userId } = gate.context;
  const requester = await getExportRequester(db, userId);
  if (!requester) {
    return actionFail('You are no longer signed in. Sign in again and try once more.');
  }
  const outcome = await deliverWorkspaceExport(db, {
    organizationId,
    userId,
    ownerEmail: requester.email,
    ownerName: requester.name,
    now: new Date(),
  });
  if (!outcome.ok) {
    return actionFail('The export email did not send. Wait a moment and try again.');
  }
  revalidatePath('/settings/security-log');
  return actionOk(
    outcome.delivery === 'inline'
      ? { delivery: 'inline', json: outcome.json, filename: outcome.filename }
      : { delivery: 'email' },
  );
}

const DeleteWorkspaceNameInput = z.string().min(1, 'Type the workspace name to confirm');

/**
 * Deleting the workspace itself (issue #332). Owner-only: the workspace
 * belongs to its owner. The typed-name gate lives in the deletion core;
 * the action only translates the refusals into sentences. On success the
 * workspace row is gone with everything that references it; the client
 * navigates home, where the signed-in root finds no workspace and sends
 * the browser onward.
 */
export async function deleteWorkspaceAction(input: {
  typedName: string;
}): Promise<ActionResult<null>> {
  const parsed = DeleteWorkspaceNameInput.safeParse(input.typedName);
  if (!parsed.success) {
    return actionFail(parsed.error.issues[0]?.message ?? DELETE_WORKSPACE_MISMATCH);
  }
  const gate = await writableContext('workspace_delete');
  if (!gate.ok) return gate.refusal;
  const { db, organizationId, userId } = gate.context;
  const result = await deleteWorkspace(db, {
    organizationId,
    typedName: parsed.data,
    actorUserId: userId,
  });
  if (!result.ok) {
    return actionFail(DELETE_WORKSPACE_MISMATCH);
  }
  return actionOk(null);
}

const RetentionDaysInput = z.number().int().nullable();

/**
 * The retention window (issue #332). Owner-only: nothing is deleted on
 * a clock unless an owner set the number. The core's range gate refuses
 * a window outside 1..3650 days; off is null, and the choice records
 * its event through the #331 recorder in the same transaction.
 */
export async function setRetentionDaysAction(input: {
  days: number | null;
}): Promise<ActionResult<{ days: number | null }>> {
  const parsed = RetentionDaysInput.safeParse(input.days);
  if (!parsed.success) {
    return actionFail('Choose a number of days, or turn the window off.');
  }
  const gate = await writableContext('workspace_retention');
  if (!gate.ok) return gate.refusal;
  const { db, organizationId, userId } = gate.context;
  const result = await changeRetention(db, {
    organizationId,
    days: parsed.data,
    actorUserId: userId,
  });
  if (!result.ok) {
    return actionFail(
      `The retention window is between ${RETENTION_MIN_DAYS} and ${RETENTION_MAX_DAYS} days.`,
    );
  }
  return actionOk({ days: result.days });
}
