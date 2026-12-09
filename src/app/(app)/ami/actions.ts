'use server';

/**
 * The Ami screen's server actions (T6, W-43, W-44, W-46): thin edges that
 * resolve the workspace from the session, call one domain function, and let
 * the page re-derive its state from the rows. Every mutation logs through
 * the domain layer, so the activity log stays the one record (W-42).
 */
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { requireWorkspaceContext } from '@/auth/workspace';
import { actionFail, actionOk, type ActionResult } from '@/core/shared/action-result';
import {
  addHouseRule,
  AUTONOMY_LEVELS,
  pauseAmi,
  removeHouseRule,
  resumeAmi,
  RuleEmptyError,
  RuleLimitReachedError,
  RuleNotOneSentenceError,
  RuleTooLongError,
  RULE_MAX_LENGTH,
  ruleHasSecondSentence,
  setPigeonholeAutonomy,
} from '@/core/ami/settings';
import { listPigeonholesWithOwners } from '@/core/ami/data';

/** The Ami screen's house-rule text (T6): trimmed, never over the cap. */
const HouseRuleInput = z.string().trim().max(RULE_MAX_LENGTH);

/** The autonomy pills' levels (W-46): the domain's own closed set. */
const AutonomyLevelInput = z.enum(AUTONOMY_LEVELS);

export async function addHouseRuleAction(text: string): Promise<ActionResult<null>> {
  const parsed = HouseRuleInput.safeParse(text);
  if (!parsed.success) {
    // Over the cap: the domain's own refusal words, so the field error is
    // the same words whichever side caught it.
    return actionFail(new RuleTooLongError().message);
  }
  // Empty and multi-sentence rules are refused with the domain's own words
  // (W-44's checker findings: both used to draw no refusal at all), before
  // the round trip where the form's pre-check did not run.
  if (parsed.data.length === 0) {
    return actionFail(new RuleEmptyError().message);
  }
  if (ruleHasSecondSentence(parsed.data)) {
    return actionFail(new RuleNotOneSentenceError().message);
  }
  const { db, organizationId, userId } = await requireWorkspaceContext();
  try {
    await addHouseRule(db, {
      organizationId,
      userId: userId,
      text: parsed.data,
    });
  } catch (error) {
    if (
      error instanceof RuleTooLongError ||
      error instanceof RuleLimitReachedError ||
      error instanceof RuleNotOneSentenceError ||
      error instanceof RuleEmptyError
    ) {
      return actionFail(error.message);
    }
    throw error;
  }
  revalidatePath('/ami');
  return actionOk(null);
}

export async function removeHouseRuleAction(ruleId: string): Promise<void> {
  const { db, organizationId, userId } = await requireWorkspaceContext();
  await removeHouseRule(db, { organizationId, userId: userId, ruleId });
  revalidatePath('/ami');
}

export async function pauseAmiAction(): Promise<void> {
  const { db, organizationId, userId } = await requireWorkspaceContext();
  await pauseAmi(db, { organizationId, userId: userId, at: new Date() });
  revalidatePath('/ami');
}

export async function resumeAmiAction(): Promise<void> {
  const { db, organizationId, userId } = await requireWorkspaceContext();
  await resumeAmi(db, { organizationId, userId: userId, at: new Date() });
  revalidatePath('/ami');
}

export async function setAutonomyAction(pigeonholeId: string, level: string): Promise<void> {
  const { db, organizationId, userId } = await requireWorkspaceContext();
  // Zod, not a cast (OD4-09): an unknown level never reaches the domain's
  // own guard.
  if (!AutonomyLevelInput.safeParse(level).success) {
    throw new Error(`Unknown autonomy level: ${level}`);
  }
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
    userId: userId,
  });
  revalidatePath('/ami');
  revalidatePath('/pigeonhole-settings');
}
