/**
 * Recording helpers for the events the auth layer mediates (issue #331):
 * sign-in rides Better Auth's session.create database hook, sign-out the
 * app edge's own sign-out call, and two-step the settings actions that
 * confirm the enrollment or disable the factor. Each helper awaits its
 * insert inline in the action's code path, the no-fire-and-forget rule:
 * a failed recording fails the request instead of vanishing.
 *
 * A person mid-first-setup has no workspace yet, and a log row needs a
 * workspace to live in, so those sign-ins record nothing; every sign-in
 * after setup names the workspace.
 */
import { getWorkspaceIdForUser } from '@/data-access/workspace';
import { recordSecurityEvent } from '@/data-access/security-events';
import type { AnyDb } from '@/data-access/types';

import { signInDetail, signOutDetail, twoStepOffDetail, twoStepOnDetail } from './events';

/**
 * The sign-in event: written from the session.create.before database hook
 * on the same database handle the auth instance was built with, awaited
 * inline so the session row and its audit line stand or fall together.
 */
export async function recordSignInEvent(db: AnyDb, userId: string): Promise<void> {
  const organizationId = await getWorkspaceIdForUser(db, userId);
  if (!organizationId) return;
  await recordSecurityEvent(db, {
    organizationId,
    action: 'sign_in',
    detail: signInDetail(),
    actorUserId: userId,
  });
}

/** The sign-out event: written by the sign-out edge after the session ends. */
export async function recordSignOutEvent(db: AnyDb, userId: string): Promise<void> {
  const organizationId = await getWorkspaceIdForUser(db, userId);
  if (!organizationId) return;
  await recordSecurityEvent(db, {
    organizationId,
    action: 'sign_out',
    detail: signOutDetail(),
    actorUserId: userId,
  });
}

/** The two-step event, for the settings actions that confirm or disable. */
export async function recordTwoStepEvent(
  db: AnyDb,
  input: { organizationId: string; userId: string; on: boolean },
): Promise<void> {
  await recordSecurityEvent(db, {
    organizationId: input.organizationId,
    action: input.on ? 'two_step_on' : 'two_step_off',
    detail: input.on ? twoStepOnDetail() : twoStepOffDetail(),
    actorUserId: input.userId,
  });
}
