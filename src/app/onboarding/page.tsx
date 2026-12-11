import type { Metadata } from 'next';
import './onboarding.css';

import { redirect } from 'next/navigation';

import { requireAuthSession } from '@/auth/session';
import { getOrganization, getWorkspaceIdForUser } from '@/core/workspace';
import {
  asSetupStep,
  isAutonomyLevel,
  isPastMailChoice,
  getSetupState,
} from '@/core/setup/service';
import { replayEntryStep } from './wizard-view';
import { getDb } from '@/db';
import { SetupWizard } from './setup-wizard';

export const metadata: Metadata = { title: 'Set up Pigeon' };

/**
 * /onboarding — the four-step setup from the first-run prototype (W-6..W-9),
 * plus the release screen. Reachable signed-in only; the app-group layout
 * redirects here while setup is incomplete (W-10's app half), so this route
 * lives outside that group to stay loop-free. `?replay=1` (the account
 * menu's Replay setup) reopens the wizard without losing anything; a
 * finished workspace without it sees the "All set" screen.
 *
 * The step-2 read does NOT run in this render (the /onboarding 504, T7,
 * 2026-12-08): a deployed environment's read is tens of seconds of model
 * calls, and awaiting it here blew Vercel's function budget. Step 2 asks
 * for it on demand through runSetupReadAction and shows its own progress.
 */
export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const replay = params.replay === '1';
  // ?resumed=1 marks the moves a replay makes AFTER it lands (the wizard
  // keeps the replay on the address, CK-2): only the menu's own ?replay=1 —
  // no resumed marker — is the entry, and only the entry resets the view to
  // step 1. A mid-replay move must render the step it saved.
  const resumed = params.resumed === '1';
  const connectedNotice = params.connected === '1';
  const consentError = typeof params.error === 'string' ? params.error : undefined;
  // A failed consent trip hands the typed address back so the field
  // comes back filled — the person said it once; the refusal does not make
  // them say it again.
  const typedAddress = typeof params.address === 'string' ? params.address : undefined;

  const session = await requireAuthSession();
  const db = getDb();
  // S-3: resolve only, never create. The person's workspace exists because
  // they created it on /start (the one creation edge); a render here for a
  // person with none would be the phantom-workspace spawn again. The
  // missing row is a broken account, not one to invent a workspace for.
  const workspaceId = await getWorkspaceIdForUser(db, session.user.id);
  if (!workspaceId) redirect('/start');
  const organization = await getOrganization(db, workspaceId);
  if (!organization) redirect('/start');
  const state = await getSetupState(db, organization.id);
  // The workspace row exists (the resolve above redirected otherwise), so
  // this is a type narrow rather than a branch the user can reach.
  if (!state) redirect('/inbox/all');

  const connected = state.gmail?.state === 'connected';
  // The setup read (W-8) is no longer awaited here: a real read is tens of
  // seconds of model calls, and the render-time read hung the function
  // into the production 504 (T7, 2026-12-08). Step 2 fetches it on demand
  // through runSetupReadAction, which shows its own progress.
  const storedChoice = state.organization.setupPastMailChoices;
  const savedStep = asSetupStep(state.organization.setupStep);
  // CK-2 (2026-12-09): a replay starts at step 1 — the persisted step is the
  // first run's, and resuming it on a replay landed a finished workspace
  // straight on step 4, one click from a silent rewrite of every level. The
  // decision lives in wizard-view so the tests read the same logic.
  const step = replayEntryStep({ replay, resumed, consentError, savedStep });
  return (
    <SetupWizard
      step={step}
      finished={state.finished}
      replay={replay}
      resumed={resumed}
      released={params.released === '1'}
      connected={connected}
      connectedNotice={connectedNotice}
      consentError={consentError}
      typedAddress={typedAddress}
      // The connected account's email (2026-12-09): a wrong-account connect
      // must be visible the moment step 1 renders, not only on /connectors.
      connectedAccount={state.gmail?.externalAccount ?? null}
      supportAddress={state.organization.supportAddress ?? ''}
      pastMailChoice={storedChoice && isPastMailChoice(storedChoice) ? storedChoice : null}
      pigeonholes={state.pigeonholes.map((hole) => ({
        id: hole.id,
        name: hole.name,
        nameKey: hole.nameKey,
        description: hole.description,
        autonomy: isAutonomyLevel(hole.autonomy) ? hole.autonomy : 'draft_only',
      }))}
    />
  );
}
