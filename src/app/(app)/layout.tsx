import type { ReactNode } from 'react';

import { requireAuthSession } from '@/auth/session';
import { getInboxSidebar } from '@/core/conversations/queue';
import { ensureWorkspaceForUser, getSetupState, isSetupIncomplete } from '@/core/setup/service';
import { getDb } from '@/db';
import { findMemberByEmail } from '@/data-access/team';
import { FindController } from '@/features/inbox/FindController';
import { RevisionPoller } from '@/features/inbox/RevisionPoller';
import { ShellFrame } from '@/ui/shell/ShellFrame';
import { accountPersonFor } from '@/ui/shell/account';
import { redirect } from 'next/navigation';
import { signOutAction } from './sign-out-action';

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
  const state = await getSetupState(db, organization.id);
  if (state && isSetupIncomplete(state)) {
    redirect('/onboarding');
  }
  const sidebar = await getInboxSidebar(db, organization.id);
  // The account menu draws the signed-in person, not the demo person
  // (Q-7's frame shows who is signed in): their name and job title from the
  // session user and their membership row, their role as the fallback.
  const membership = await findMemberByEmail(db, organization.id, session.user.email);
  const person = accountPersonFor({
    id: session.user.id,
    name: session.user.name,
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
        holes: sidebar.pigeonholes.map((hole) => ({
          id: hole.id,
          name: hole.name,
          slug: hole.nameKey,
          open: hole.open,
        })),
      }}
      find={<FindController variant="panel" />}
      findSheet={<FindController variant="sheet" />}
    >
      <RevisionPoller />
      {children}
    </ShellFrame>
  );
}
