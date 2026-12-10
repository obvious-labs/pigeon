import type { ReactNode } from 'react';
import { cookies } from 'next/headers';

import { requireAuthSession } from '@/auth/session';
import { startTrial } from '@/core/billing/service';
import { parseSignupIntent, SIGNUP_INTENT_COOKIE } from '@/core/billing/signup-intent';
import { ensureWorkspaceForUser, getSetupState, isSetupIncomplete } from '@/core/setup/service';
import { personDisplayName } from '@/core/shared/names';
import { getShellCounts } from '@/core/shell/counts';
import { getDb } from '@/db';
import { findMemberByEmail } from '@/core/team/data';
import { FindController } from '@/features/inbox/FindController';
import { RevisionPoller } from '@/features/inbox/RevisionPoller';
import { ShellFrame } from '@/ui/shell/ShellFrame';
import { accountPersonFor } from '@/ui/shell/account';
import { redirect } from 'next/navigation';
import { signOutAction } from './sign-out-action';
import { resumeAmiAction } from './ami/actions';
import { renameWorkspaceAction } from './pigeonhole-settings/actions';

/**
 * The signed-in app shell wraps the app route group only. Public pages live
 * in the (site) group, whose layout renders no shell markup (T1 P-1). The
 * session is re-checked server-side here on every request — the proxy guard
 * rejects requests without a cookie; this rejects requests whose cookie does
 * not resolve to a real session (W-10's signed-out half). The shell gets the
 * workspace's live counts (W-13) and its Find controllers (W-19); the
 * poller refreshes the route when the workspace changes (W-20).
 *
 * The layout is also where W-5's landing and W-10's app half live: the
 * workspace is resolved idempotently for every request (a first sign-in
 * creates it — resolveWorkspaceId's missing-workspace error is caught one
 * layer up by being prevented here), and any app page redirects to setup
 * while setup is incomplete — including the page a fresh sign-in lands on
 * (/inbox/all).
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireAuthSession();
  const db = getDb();
  const organization = await ensureWorkspaceForUser(db, {
    id: session.user.id,
    email: session.user.email,
  });
  // The Flock-trial sign-up intent (P-7): the pricing CTA marked the
  // browser, the mark rides sign-in in a first-party cookie, and a fresh
  // sign-up from it starts the 14-day trial here, before the setup
  // redirect can drop the request. startTrial is idempotent per the
  // billing domain's rules (one trial, fledgling only), so a stale cookie
  // on an existing workspace is a no-op, and a sign-up without the mark
  // stays on Fledgling. The cookie is read-only here: a server component
  // cannot clear it, and the expired mark changes nothing. Only the
  // workspace's owner starts the trial (W-76, B-10): the pricing cookie
  // rides any browser, so a member's mark must never flip the plan.
  const membership = await findMemberByEmail(db, organization.id, session.user.email);
  if (
    membership?.role === 'owner' &&
    parseSignupIntent((await cookies()).get(SIGNUP_INTENT_COOKIE)?.value) === 'flock_trial'
  ) {
    await startTrial(db, organization.id);
  }
  const state = await getSetupState(db, organization.id);
  if (state && isSetupIncomplete(state)) {
    redirect('/onboarding');
  }
  const sidebar = await getShellCounts(db, organization.id);
  // The account menu draws the signed-in person, not the demo person
  // (Q-7's frame shows who is signed in): their name and job title from the
  // session user and their membership row, their role as the fallback.
  const person = accountPersonFor({
    id: session.user.id,
    // Magic-link rows created before the auth create-hook filled names at
    // the source carry an empty name (W-60, T2): derive it from the address
    // so the account menu never draws a blank on either width.
    name: personDisplayName(session.user.name, session.user.email),
    title: membership?.jobTitle ?? null,
    role: membership?.role ?? 'member',
    workspace: organization.name,
  });
  return (
    <ShellFrame
      onSignOut={signOutAction}
      person={person}
      sidebar={{
        inboxOpen: sidebar.inboxOpen,
        holes: sidebar.holes,
        flocksInAir: sidebar.flocksInAir,
        amiDrafts: sidebar.amiDrafts,
        connectorsConnected: sidebar.connectorsConnected,
        connectorsTotal: sidebar.connectorsTotal,
        amiAnsweredToday: sidebar.amiAnsweredToday,
        amiPaused: sidebar.amiPaused,
        firstDay: sidebar.firstDay,
      }}
      onResumeAmi={resumeAmiAction}
      onRenameWorkspace={renameWorkspaceAction}
      find={<FindController variant="panel" />}
      findSheet={<FindController variant="sheet" />}
    >
      <RevisionPoller />
      {children}
    </ShellFrame>
  );
}
