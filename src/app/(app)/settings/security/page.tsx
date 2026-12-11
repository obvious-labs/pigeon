import type { Metadata } from 'next';
import { headers } from 'next/headers';

import { requireWorkspaceContext } from '@/auth/workspace';
import { requireAuthSession } from '@/auth/session';
import { listMySessions, myTwoFactorEnabled } from '@/core/account';
import {
  myMemberships,
  refusalWorkspaceId,
  soleOwnerOrganizationId,
} from '@/core/account/deletion';
import { getOrganization } from '@/core/workspace';
import { viewerTimeZoneFromHeader } from '@/core/shared/viewer-zone';
import { SecurityScreen } from '@/features/account/SecurityScreen';
import {
  confirmTotpEnrollmentAction,
  deleteAccountAction,
  disableTotpAction,
  revokeSessionAction,
  startTotpEnrollmentAction,
} from './actions';

export const metadata: Metadata = {
  title: 'Sign-in and sessions',
};

/**
 * The sign-in and sessions screen (issue #330): the person's two-step
 * verification control and their own active sessions. The rows are read
 * from the database on every request, so an ended session's browser is
 * signed out on its next request. The rows' clocks read the viewer's zone
 * (TZ-1, matching the security log): the server draws them in the request
 * header's zone, and the screen adopts the browser's own zone after mount.
 */
export default async function SecurityPage() {
  const context = await requireWorkspaceContext();
  const authSession = await requireAuthSession();
  const db = context.db;
  const [twoFactorEnabled, sessions, memberships, soleOwnerId] = await Promise.all([
    myTwoFactorEnabled(db, authSession.user.id),
    listMySessions(db, authSession.user.id),
    myMemberships(db, authSession.user.id),
    soleOwnerOrganizationId(db, authSession.user.id),
  ]);
  // TZ-1: the first render's clocks read the viewer's header zone, the zone
  // the client leaf starts from so hydration matches.
  const timeZone = viewerTimeZoneFromHeader((await headers()).get('x-vercel-ip-timezone'));
  // The log's entry point moves to where the security controls live (#331
  // walk): owners only, since the log itself refuses members.
  const isOwner = context.member.role === 'owner';
  return (
    <SecurityScreen
      timeZone={timeZone}
      securityLogHref={isOwner ? '/settings/security-log' : undefined}
      twoFactorEnabled={twoFactorEnabled}
      currentSessionId={authSession.session.id}
      sessions={sessions.map((row) => ({
        id: row.id,
        userAgent: row.userAgent,
        ipAddress: row.ipAddress,
        startedAt: row.createdAt.toISOString(),
      }))}
      startEnrollment={startTotpEnrollmentAction}
      confirmEnrollment={confirmTotpEnrollmentAction}
      disableTwoFactor={disableTotpAction}
      revokeSession={revokeSessionAction}
      deleteAccount={{
        // The act renders for every signed-in person (the walk's
        // reachability finding): a sole owner sees the refusal sentence on
        // the card instead of finding nothing. The action re-checks the
        // gate, so a stale render cannot act. The refusal names the
        // blocking workspace (the re-walk's F-D): the gate can refuse over
        // a sole ownership in another workspace, and naming the current
        // one sent the person hunting a role they do not hold here.
        workspaceName:
          (await getOrganization(db, refusalWorkspaceId(soleOwnerId, context.organizationId)))
            ?.name ?? '',
        workspaceCount: memberships.length,
        soleOwner: soleOwnerId !== undefined,
        run: deleteAccountAction,
      }}
    />
  );
}
