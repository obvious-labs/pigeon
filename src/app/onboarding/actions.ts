'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { requireAuthSession } from '@/auth/session';
import { requireRole, requireWorkspaceContext } from '@/auth/workspace';
import {
  actionFail,
  actionInputFail,
  actionOk,
  type ActionResult,
} from '@/core/shared/action-result';
import {
  fetchRecentMailPreview,
  goToSetupStep,
  releaseAmi,
  runSetupRead,
  savePastMailChoice,
  startGmailConsent,
  PAST_MAIL_CHOICES,
  type AutonomyLevel,
  type PastMailChoice,
  type RecentMailPreviewRow,
  type SetupReadResult,
  type SortRead,
} from '@/core/setup/service';
// moves AUTONOMY_LEVELS into core/shared/enums.ts; until then
// the one existing export lives in the Ami settings module.
import { AUTONOMY_LEVELS } from '@/core/ami/settings';
import { signInAddressError, SUPPORT_ADDRESS_ERROR } from '@/core/shared/text';
import { getWorkspaceIdForUser, WorkspaceMissingError } from '@/core/workspace';
import { getDb } from '@/db';
import { getEnv } from '@/env';

/**
 * /onboarding's server actions (W-6..W-9): the thin edge between the wizard
 * and the setup domain. Each one resolves the session's workspace, calls one
 * domain function, and refreshes the setup screen — the wizard holds no
 * logic of its own, so a reload of any step renders the same row. Every
 * result rides the one ActionResult envelope; the navigation URL
 * is the success payload's `url`.
 */

async function workspace(): Promise<{ db: ReturnType<typeof getDb>; organizationId: string }> {
  const session = await requireAuthSession();
  const db = getDb();
  // S-3: resolve only, never create. The wizard runs after /start, where the
  // person named their workspace; an action here auto-creating one is the
  // phantom-workspace spawn. The setup edges own the missing-workspace
  // error, and a person without a workspace has no wizard to act in.
  const workspaceId = await getWorkspaceIdForUser(db, session.user.id);
  if (!workspaceId) {
    throw new WorkspaceMissingError(session.user.id);
  }
  return { db, organizationId: workspaceId };
}

/** The setup domain's own value domains, parsed at the edge. */
const SupportAddressInput = z.string().email();
const PastMailChoiceInput = z.enum(PAST_MAIL_CHOICES);
const StepInput = z.number().int().min(1).max(9);
const StartingAutonomyInput = z.enum(AUTONOMY_LEVELS);

/**
 * Step 1's "Connect Gmail": validate the address and return the consent URL.
 * Emulated mode returns the local callback path; real mode returns Google's
 * authorize URL. A malformed address is refused with the criteria's words
 * before anything opens (W-7). `replay` marks a trip begun from a
 * replayed wizard so a refusal's return keeps the replay on the address.
 */
export async function startConsentAction(
  supportAddress: string,
  replay = false,
): Promise<ActionResult<null>> {
  // Zod first: a malformed address is refused with the criteria's
  // own words (W-7) before anything opens — the same sentence the service
  // refuses, so the field error is identical whichever side caught it.
  if (!SupportAddressInput.safeParse(supportAddress).success) {
    // The criteria's own words (W-7) — the same sentence the service
    // refuses, so the field error is identical whichever side caught it.
    return { ok: false, error: signInAddressError(supportAddress) ?? SUPPORT_ADDRESS_ERROR };
  }
  const { db, organizationId } = await workspace();
  const result = await startGmailConsent(db, {
    env: getEnv(),
    organizationId,
    supportAddress,
    replay,
  });
  if (!result.ok) {
    return { ok: false, error: result.error };
  }
  return actionOk(null, { url: result.url });
}

/** The step-1 "Bring in past mail?" choice, then on to step 2. */
export async function savePastMailChoiceAction(
  choice: PastMailChoice,
): Promise<ActionResult<null>> {
  if (!PastMailChoiceInput.safeParse(choice).success) return actionInputFail();
  const { db, organizationId } = await workspace();
  // The window backfill reads the mode from the env inside the service (the
  // app layer carries no adapter-mode logic): emulated mode skips it — the
  // scripted double has no durable mailbox history (decision 0008).
  await savePastMailChoice(db, { organizationId, choice, env: getEnv() });
  revalidatePath('/onboarding');
  // Same clean-URL navigation as goToStepAction (2026-12-09): this advance
  // must not leave a callback ?error= riding the address, or the revalidated
  // render re-pins step 1 over the just-persisted step 2 and Continue reads
  // as dead.
  return actionOk(null, { url: '/onboarding' });
}

/**
 * Step 4's last click (W-9): the chosen starting autonomy applies to every
 * pigeonhole still on its seed default, then the leash comes off and setup
 * is finished. The level rides with the release because the prototype's
 * step 4 is one choice for the whole workspace, not one per hole.
 *
 * The one privileged onboarding action: a release rewrites every
 * pigeonhole's leash, so only the workspace's owner may call it — the same
 * requireRole gate every other edge uses (W-76). The remaining actions stay
 * owner-agnostic: moving through the steps and connecting Gmail are setup
 * work any signed-in member of the workspace may do.
 */
export async function releaseAction(startingAutonomy: AutonomyLevel): Promise<ActionResult<null>> {
  if (!StartingAutonomyInput.safeParse(startingAutonomy).success) return actionInputFail();
  const context = await requireWorkspaceContext();
  await requireRole(context, 'owner');
  await releaseAmi(context.db, context.organizationId, { startingAutonomy });
  revalidatePath('/onboarding');
  // Whole-page navigation with the release flag: a replay's wizard must show
  // the "All set" screen after this click, and ?released=1 is what tells it
  // the release just landed (see wizard-view.ts — a replay cannot infer it
  // from `finished`, which was already true when the replay began).
  return actionOk(null, { url: '/onboarding?released=1' });
}

/** Back and the step rail: reopen any step the workspace has reached (W-6). */
export async function goToStepAction(step: number): Promise<ActionResult<null>> {
  if (!StepInput.safeParse(step).success) return actionInputFail();
  const { db, organizationId } = await workspace();
  await goToSetupStep(db, { organizationId, step });
  revalidatePath('/onboarding');
  // A deliberate move navigates whole-page to the bare /onboarding URL: a
  // callback ?error= still riding the address must not survive the click and
  // re-pin step 1 over the just-persisted step on the revalidated render —
  // that re-pin is what made "Skip for now" dead (2026-12-09). The pin
  // itself stays (page.tsx): an error LANDING still pins step 1; clicking
  // any navigation is the person saying they have read it.
  return actionOk(null, { url: '/onboarding' });
}

/**
 * Step 1's past-mail preview (the hardcoded-samples defect, 2026-12-09):
 * the connected branch asks for the mailbox's real recent messages here,
 * on demand instead of in the render (the same shape as step 2's read —
 * the /onboarding 504, T7, 2026-12-08). Nothing is persisted and no Ami
 * sort runs. Every failure is a sentence, never an HTTP 500.
 */
export async function fetchRecentMailPreviewAction(): Promise<
  ActionResult<{ messages: RecentMailPreviewRow[] }>
> {
  const { db, organizationId } = await workspace();
  const result = await fetchRecentMailPreview(db, { env: getEnv(), organizationId });
  if ('error' in result) {
    return actionFail(result.error);
  }
  return actionOk({ messages: result.messages });
}

/**
 * Step 2's read (W-8), run on demand instead of in the render (the
 * /onboarding 504, T7, 2026-12-08): a real read takes tens of seconds of
 * model calls, and awaiting it in the page render blew Vercel's function
 * budget. The wizard asks for it here — the card shows its progress while
 * the bounded read runs — and hands back the tallies or the failure.
 * The read never throws: a workspace with no usable mailbox comes back as
 * `notConnected` (step 2's empty-mailbox onboarding copy), any other
 * adapter failure as a sentence — never an HTTP 500 (2026-12-09).
 */
/**
 * ActionResult exemption (written down): the failure carries a
 * `notConnected` discriminator the one-error-line envelope has no room
 * for — the wizard's step draws it to offer the reconnect path.
 */
export async function runSetupReadAction(): Promise<
  { ok: true; read: SortRead } | { ok: false; read: null; error: string; notConnected?: true }
> {
  const { db, organizationId } = await workspace();
  const result: SetupReadResult = await runSetupRead(db, { env: getEnv(), organizationId });
  if ('error' in result) {
    return { ok: false, read: null, error: result.error, notConnected: result.notConnected };
  }
  return { ok: true, read: result.read };
}
