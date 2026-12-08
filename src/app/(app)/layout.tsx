import type { ReactNode } from 'react';

import { requireAuthSession } from '@/auth/session';
import { getInboxSidebar } from '@/core/conversations/queue';
import { resolveWorkspaceId } from '@/core/workspace';
import { getDb } from '@/db';
import { FindController } from '@/features/inbox/FindController';
import { RevisionPoller } from '@/features/inbox/RevisionPoller';
import { ShellFrame } from '@/ui/shell/ShellFrame';
import { signOutAction } from './sign-out-action';

/**
 * The signed-in app shell wraps the app route group only. Public pages live
 * in the (site) group, whose layout renders no shell markup (T1 P-1). The
 * session is re-checked server-side here on every request — the proxy guard
 * rejects requests without a cookie; this rejects requests whose cookie does
 * not resolve to a real session (W-10's signed-out half). The shell gets the
 * workspace's live counts (W-13) and its Find controllers (W-19); the
 * poller refreshes the route when the workspace changes (W-20).
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, session.user.id);
  const sidebar = await getInboxSidebar(db, organizationId);
  return (
    <ShellFrame
      onSignOut={signOutAction}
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
