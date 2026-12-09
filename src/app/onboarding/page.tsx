import './onboarding.css';

import { redirect } from 'next/navigation';

import { requireAuthSession } from '@/auth/session';
import {
  asSetupStep,
  isAutonomyLevel,
  isPastMailChoice,
  ensureWorkspaceForUser,
  getSetupState,
  runSetupRead,
  type SortRead,
} from '@/core/setup/service';
import { getDb } from '@/db';
import { getEnv } from '@/env';
import { SetupWizard } from './setup-wizard';

/**
 * /onboarding — the four-step setup from the first-run prototype (W-6..W-9),
 * plus the release screen. Reachable signed-in only; the app-group layout
 * redirects here while setup is incomplete (W-10's app half), so this route
 * lives outside that group to stay loop-free. `?replay=1` (the account
 * menu's Replay setup) reopens the wizard without losing anything; a
 * finished workspace without it sees the "All set" screen.
 *
 * The step-2 read runs here when Gmail is connected (W-8): emulated mode is
 * instant through the scripted doubles; a deployed environment reads the
 * connected mailbox through the real adapters.
 */
export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const replay = params.replay === '1';
  const connectedNotice = params.connected === '1';
  const consentError = typeof params.error === 'string' ? params.error : undefined;

  const session = await requireAuthSession();
  const db = getDb();
  const organization = await ensureWorkspaceForUser(db, {
    id: session.user.id,
    email: session.user.email,
  });
  const state = await getSetupState(db, organization.id);
  // ensureWorkspaceForUser always returns a workspace, so this is a type
  // narrow rather than a branch the user can reach.
  if (!state) redirect('/inbox/all');

  const connected = state.gmail?.state === 'connected';
  // W-8 draws the read on step 2 only, and it is the one expensive thing
  // this render can do — a real mailbox read is bounded, but it is still
  // tens of seconds of model calls. Running it on every /onboarding GET
  // (any step, even after connecting) is what hung the function into the
  // production 504 (T7, 2026-12-08): only read when step 2 will show it.
  const step = asSetupStep(state.organization.setupStep);
  let read: SortRead | null = null;
  let readError: string | undefined;
  if (connected && !state.finished && step === 2) {
    const result = await runSetupRead(db, { env: getEnv(), organizationId: organization.id });
    if ('error' in result) {
      readError = result.error;
    } else {
      read = result.read;
    }
  }

  const storedChoice = state.organization.setupPastMailChoices;
  return (
    <SetupWizard
      step={step}
      finished={state.finished}
      replay={replay}
      connected={connected}
      connectedNotice={connectedNotice}
      consentError={consentError}
      supportAddress={state.organization.supportAddress ?? ''}
      pastMailChoice={storedChoice && isPastMailChoice(storedChoice) ? storedChoice : null}
      pigeonholes={state.pigeonholes.map((hole) => ({
        id: hole.id,
        name: hole.name,
        nameKey: hole.nameKey,
        description: hole.description,
        autonomy: isAutonomyLevel(hole.autonomy) ? hole.autonomy : 'draft_only',
      }))}
      read={read}
      readError={readError}
    />
  );
}
