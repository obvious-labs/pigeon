'use server';

/**
 * The Ami screen's server actions (T6, W-43, W-44, W-46): thin edges that
 * resolve the workspace from the session, call one domain function, and let
 * the page re-derive its state from the rows. Every mutation logs through
 * the domain layer, so the activity log stays the one record (W-42).
 */
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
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
  addHouseRule,
  AMI_READING_MODES,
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
  setAmiReadingMode,
  setPigeonholeAutonomy,
} from '@/core/ami/settings';
import {
  ActivityCursorInput,
  listPigeonholesWithOwners,
  listWorkspaceActivity,
  nextActivityCursor,
} from '@/core/ami/data';
import type { AmiActivityPage } from '@/features/ami/view';
import { toActivityView } from '@/features/ami/view';
import { viewerTimeZoneFromHeader } from '@/core/shared/viewer-zone';

/** The Ami screen's house-rule text (T6): trimmed, never over the cap. */
const HouseRuleInput = z.string().trim().max(RULE_MAX_LENGTH);

/** The autonomy pills' levels (W-46): the domain's own closed set. */
const AutonomyLevelInput = z.enum(AUTONOMY_LEVELS);

/**
 * The owner gate's edge (decision 0031): every Ami settings action checks
 * the gate first — house rules, pause/resume and autonomy are workspace
 * settings, and the workspace's settings belong to its owner. The activity
 * feed's read below stays on the plain workspace context.
 *
 * A refusal comes back as the action's own failure result (B2): the
 * designed words, logged — a thrown RoleRefusedError crossed the action
 * boundary and either crashed the member's page into the error boundary
 * (pause, autonomy, remove-rule) or vanished into an unhandled rejection
 * (add-rule) on the Dec 10 member walk. The invite form's edge drew the
 * same conclusion in f45eb83. Any other error — the seat lockout among
 * them — still throws: nothing here swallows it.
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
  const gate = await writableContext('ami_add_rule');
  if (!gate.ok) return gate.refusal;
  const { db, organizationId, userId } = gate.context;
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

export async function removeHouseRuleAction(ruleId: string): Promise<ActionResult<null>> {
  // Zod, not a cast: the id is a non-empty string before the
  // domain sees it.
  if (!z.string().min(1).safeParse(ruleId).success) {
    return actionInputFail();
  }
  const gate = await writableContext('ami_remove_rule');
  if (!gate.ok) return gate.refusal;
  const { db, organizationId, userId } = gate.context;
  await removeHouseRule(db, { organizationId, userId: userId, ruleId });
  revalidatePath('/ami');
  return actionOk(null);
}

export async function pauseAmiAction(): Promise<ActionResult<null>> {
  const gate = await writableContext('ami_pause');
  if (!gate.ok) return gate.refusal;
  const { db, organizationId, userId } = gate.context;
  await pauseAmi(db, { organizationId, userId: userId, at: new Date() });
  revalidatePath('/ami');
  return actionOk(null);
}

export async function resumeAmiAction(): Promise<ActionResult<null>> {
  const gate = await writableContext('ami_resume');
  if (!gate.ok) return gate.refusal;
  const { db, organizationId, userId } = gate.context;
  await resumeAmi(db, { organizationId, userId: userId, at: new Date() });
  revalidatePath('/ami');
  return actionOk(null);
}

export async function setAutonomyAction(
  pigeonholeId: string,
  level: string,
): Promise<ActionResult<null>> {
  const gate = await writableContext('ami_set_autonomy');
  if (!gate.ok) return gate.refusal;
  const { db, organizationId, userId } = gate.context;
  // Zod, not a cast: an unknown level never reaches the domain's
  // own guard.
  const parsed = z
    .object({ pigeonholeId: z.string().min(1), level: AutonomyLevelInput })
    .safeParse({ pigeonholeId, level });
  if (!parsed.success) {
    // A-15: a refusal is words the card draws, never a raw throw — the
    // thrown 500 left the pill press with no answer at all (Q-4).
    return actionFail(
      'That autonomy level is not one of the choices. Refresh the page and try again.',
    );
  }
  // The log line names the hole; the caller passes its id and the name
  // comes from the workspace's own rows.
  const holes = await listPigeonholesWithOwners(db, organizationId);
  const hole = holes.find((h) => h.hole.id === pigeonholeId);
  if (!hole) {
    return actionFail('That pigeonhole is gone. Refresh the page and try again.');
  }
  await setPigeonholeAutonomy(db, {
    organizationId,
    pigeonholeId: parsed.data.pigeonholeId,
    pigeonholeName: hole.hole.name,
    level: parsed.data.level,
    userId: userId,
  });
  revalidatePath('/ami');
  revalidatePath('/pigeonhole-settings');
  return actionOk(null);
}

/** The What Ami reads card's pill values (issue #333): the domain's closed set. */
const AmiReadingInput = z.enum(AMI_READING_MODES);

/**
 * Set what Ami may read (issue #333): the workspace's redaction choice.
 * Like every Ami settings action, the owner gate decides first (decision
 * 0031) — what reaches the model is the workspace owner's call.
 */
export async function setAmiReadingAction(reading: string): Promise<ActionResult<null>> {
  const parsed = AmiReadingInput.safeParse(reading);
  if (!parsed.success) {
    return actionInputFail();
  }
  const gate = await writableContext('ami_set_reading');
  if (!gate.ok) return gate.refusal;
  const { db, organizationId, userId } = gate.context;
  await setAmiReadingMode(db, {
    organizationId,
    userId: userId,
    reading: parsed.data,
  });
  revalidatePath('/ami');
  return actionOk(null);
}

/**
 * The Show older control's page: the next older page of
 * the workspace's activity feed, decoded from the cursor the feed holds.
 * A read, not a mutation: no revalidation, so the rows the person has
 * already scrolled through stay on the screen and the page appends. The
 * query scopes to the signed-in workspace, so a cursor can never pull
 * another workspace's rows.
 */
export async function loadOlderActivityAction(
  rawCursor: string,
): Promise<ActionResult<AmiActivityPage>> {
  const parsed = z.object({ cursor: ActivityCursorInput }).safeParse({ cursor: rawCursor });
  if (!parsed.success) {
    return actionInputFail();
  }
  const { db, organizationId } = await requireWorkspaceContext();
  // TZ-1 residue: the older pages' clocks answer to the same zone the
  // first page drew (the viewer's header), not the server's runtime.
  const timeZone = viewerTimeZoneFromHeader((await headers()).get('x-vercel-ip-timezone'));
  const rows = await listWorkspaceActivity(db, organizationId, parsed.data.cursor);
  return actionOk({
    // The arrow, not a bare map(toActivityView): the array index would
    // otherwise land in the view mapper's timeZone parameter (TZ-1).
    rows: rows.map((row) => toActivityView(row, timeZone)),
    nextCursor: nextActivityCursor(rows.map((row) => row.entry)),
  });
}
