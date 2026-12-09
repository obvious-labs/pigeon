'use server';

/**
 * The Ami screen's server actions (T6, W-43, W-44, W-46): thin edges that
 * resolve the workspace from the session, call one domain function, and let
 * the page re-derive its state from the rows. Every mutation logs through
 * the domain layer, so the activity log stays the one record (W-42).
 */
import { revalidatePath } from 'next/cache';

import { requireAuthSession } from '@/auth/session';
import {
  addHouseRule,
  pauseAmi,
  removeHouseRule,
  resumeAmi,
  RuleLimitReachedError,
  RuleTooLongError,
  setPigeonholeAutonomy,
} from '@/core/ami/settings';
import { listPigeonholesWithOwners } from '@/data-access/ami';
import { getDb } from '@/db';
import { resolveWorkspaceId } from '@/core/workspace';

/** The action result the rule form draws: either nothing or one error line. */
export interface RuleActionResult {
  error?: string;
}

export async function addHouseRuleAction(text: string): Promise<RuleActionResult> {
  const session = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, session.user.id);
  try {
    await addHouseRule(db, {
      organizationId,
      userId: session.user.id,
      text,
    });
  } catch (error) {
    if (error instanceof RuleTooLongError || error instanceof RuleLimitReachedError) {
      return { error: error.message };
    }
    throw error;
  }
  revalidatePath('/ami');
  return {};
}

export async function removeHouseRuleAction(ruleId: string): Promise<void> {
  const session = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, session.user.id);
  await removeHouseRule(db, { organizationId, userId: session.user.id, ruleId });
  revalidatePath('/ami');
}

export async function pauseAmiAction(): Promise<void> {
  const session = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, session.user.id);
  await pauseAmi(db, { organizationId, userId: session.user.id, at: new Date() });
  revalidatePath('/ami');
}

export async function resumeAmiAction(): Promise<void> {
  const session = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, session.user.id);
  await resumeAmi(db, { organizationId, userId: session.user.id, at: new Date() });
  revalidatePath('/ami');
}

export async function setAutonomyAction(pigeonholeId: string, level: string): Promise<void> {
  const session = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, session.user.id);
  // The log line names the hole; the caller passes its id and the name
  // comes from the workspace's own rows.
  const holes = await listPigeonholesWithOwners(db, organizationId);
  const hole = holes.find((h) => h.hole.id === pigeonholeId);
  if (!hole) {
    throw new Error(`Unknown pigeonhole: ${pigeonholeId}`);
  }
  await setPigeonholeAutonomy(db, {
    organizationId,
    pigeonholeId,
    pigeonholeName: hole.hole.name,
    level,
    userId: session.user.id,
  });
  revalidatePath('/ami');
  revalidatePath('/pigeonhole-settings');
}
