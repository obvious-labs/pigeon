import type { ReactNode } from 'react';
import { cookies } from 'next/headers';
import { after } from 'next/server';

import { requireAuthSession } from '@/auth/session';
import { WORKSPACE_MISSING_REDIRECT } from '@/auth/workspace';
import { startTrial } from '@/core/billing/service';
import { parseSignupIntent, SIGNUP_INTENT_COOKIE } from '@/core/billing/signup-intent';
import { getOrganization, getWorkspaceIdForUser } from '@/core/workspace';
import { getSetupState, isSetupIncomplete } from '@/core/setup/service';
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
 * The layout is also where W-10's app half lives: the workspace is resolved
 * for every request, and any app page redirects to setup while setup is
 * incomplete — including the page a fresh sign-in lands on (/inbox/all).
 * A person with no workspace is never auto-created one here (S-3, the
 * re-walk's F-B): they are routed to /start, the create-or-join screen.
 *
 * Rendering practice: the independent reads — membership, setup
 * state, intent cookie — run in one Promise.all; the trial write leaves the
 * render path into after(); the sidebar counts stream as a promise that the
 * shell's Suspense boundaries resolve, so a page's own content renders while
 * the counts finish.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireAuthSession();
  const db = getDb();
  // S-3: resolve only, never create. A person with no workspace goes to the
  // create-or-join screen; nothing here invents a workspace they did not
  // name (the phantom-workspace fix). The screen's action is the one
  // creation edge in the product.
  const workspaceId = await getWorkspaceIdForUser(db, session.user.id);
  if (!workspaceId) redirect(WORKSPACE_MISSING_REDIRECT);
  const organization = await getOrganization(db, workspaceId);
  if (!organization) redirect(WORKSPACE_MISSING_REDIRECT);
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
  const [membership, state, intent] = await Promise.all([
    findMemberByEmail(db, organization.id, session.user.email),
    getSetupState(db, organization.id),
    cookies().then((store) => store.get(SIGNUP_INTENT_COOKIE)?.value),
  ]);
  if (membership?.role === 'owner' && parseSignupIntent(intent) === 'flock_trial') {
    // The write out of the render path: the response — even a
    // redirect — is not held behind the trial write, and a failed write is
    // logged instead of failing the navigation. startTrial is idempotent,
    // so a retry through the pricing CTA re-runs it safely.
    after(() =>
      startTrial(db, organization.id).catch((error: unknown) => {
        console.error('[app-layout] the flock-trial write failed after the response', error);
      }),
    );
  }
  if (state && isSetupIncomplete(state)) {
    redirect('/onboarding');
  }
  // The counts are NOT awaited: the promise crosses into the
  // shell and resolves inside its Suspense boundaries.
  const sidebar = getShellCounts(db, organization.id);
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
      sidebar={sidebar}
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
