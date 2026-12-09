'use server';

import { revalidatePath } from 'next/cache';

import { requireAuthSession } from '@/auth/session';
import {
  ensureWorkspaceForUser,
  goToSetupStep,
  releaseAmi,
  runSetupRead,
  savePastMailChoice,
  setAutonomy,
  startGmailConsent,
  type AutonomyLevel,
  type PastMailChoice,
  type SetupReadResult,
  type SortRead,
} from '@/core/setup/service';
import { getDb } from '@/db';
import { getEnv } from '@/env';

/**
 * /onboarding's server actions (W-6..W-9): the thin edge between the wizard
 * and the setup domain. Each one resolves the session's workspace, calls one
 * domain function, and refreshes the setup screen — the wizard holds no
 * logic of its own, so a reload of any step renders the same row.
 */

/** What an action hands back to the wizard: the new view or a sentence. */
export type ActionResult = { ok: true; url?: string } | { ok: false; error: string };

async function workspace(): Promise<{ db: ReturnType<typeof getDb>; organizationId: string }> {
  const session = await requireAuthSession();
  const db = getDb();
  const organization = await ensureWorkspaceForUser(db, {
    id: session.user.id,
    email: session.user.email,
  });
  return { db, organizationId: organization.id };
}

/**
 * Step 1's "Connect Gmail": validate the address and return the consent URL.
 * Emulated mode returns the local callback path; real mode returns Google's
 * authorize URL. A malformed address is refused with the criteria's words
 * before anything opens (W-7).
 */
export async function startConsentAction(supportAddress: string): Promise<ActionResult> {
  const { db, organizationId } = await workspace();
  const result = await startGmailConsent(db, {
    env: getEnv(),
    organizationId,
    supportAddress,
  });
  if (!result.ok) {
    return { ok: false, error: result.error };
  }
  return { ok: true, url: result.url };
}

/** The step-1 "Bring in past mail?" choice, then on to step 2. */
export async function savePastMailChoiceAction(choice: PastMailChoice): Promise<ActionResult> {
  const { db, organizationId } = await workspace();
  await savePastMailChoice(db, { organizationId, choice });
  revalidatePath('/onboarding');
  return { ok: true };
}

/** Step 4's leash: one pigeonhole's level (W-9). */
export async function setAutonomyAction(
  pigeonholeId: string,
  level: AutonomyLevel,
): Promise<ActionResult> {
  const { db, organizationId } = await workspace();
  await setAutonomy(db, { organizationId, pigeonholeId, level });
  revalidatePath('/onboarding');
  return { ok: true };
}

/** Back and the step rail: reopen any step the workspace has reached (W-6). */
export async function goToStepAction(step: number): Promise<ActionResult> {
  const { db, organizationId } = await workspace();
  await goToSetupStep(db, { organizationId, step });
  revalidatePath('/onboarding');
  return { ok: true };
}

/** Step 4's last click: the leash comes off and setup is finished (W-9). */
export async function releaseAction(): Promise<ActionResult> {
  const { db, organizationId } = await workspace();
  await releaseAmi(db, organizationId);
  revalidatePath('/onboarding');
  // Whole-page navigation with the release flag: a replay's wizard must show
  // the "All set" screen after this click, and ?released=1 is what tells it
  // the release just landed (see wizard-view.ts — a replay cannot infer it
  // from `finished`, which was already true when the replay began).
  return { ok: true, url: '/onboarding?released=1' };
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
export async function runSetupReadAction(): Promise<
  { read: SortRead } | { read: null; error: string; notConnected?: true }
> {
  const { db, organizationId } = await workspace();
  const result: SetupReadResult = await runSetupRead(db, { env: getEnv(), organizationId });
  if ('error' in result) {
    return { read: null, error: result.error, notConnected: result.notConnected };
  }
  return { read: result.read };
}
