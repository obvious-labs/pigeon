import type { Metadata } from 'next';
import { headers } from 'next/headers';

import { requireWorkspaceContext } from '@/auth/workspace';
import { requireAuthSession } from '@/auth/session';
import { listMySessions, myTwoFactorEnabled } from '@/core/account';
import { myMemberships, soleOwnerOrganizationId } from '@/core/account/deletion';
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
      deleteAccount={
        // The act renders only when the gate would let it through today;
        // the action re-checks the gate, so a stale render cannot act.
        soleOwnerId === undefined
          ? {
              workspaceName: (await getOrganization(db, context.organizationId))?.name ?? '',
              workspaceCount: memberships.length,
              run: deleteAccountAction,
            }
          : undefined
      }
    />
  );
}
