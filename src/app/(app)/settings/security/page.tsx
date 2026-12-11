import type { Metadata } from 'next';

import { requireAuthSession } from '@/auth/session';
import { listMySessions, myTwoFactorEnabled } from '@/core/account';
import { getDb } from '@/db';
import { SecurityScreen } from '@/features/account/SecurityScreen';
import {
  confirmTotpEnrollmentAction,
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
 * signed out on its next request.
 */
export default async function SecurityPage() {
  const authSession = await requireAuthSession();
  const db = await getDb();
  const [twoFactorEnabled, sessions] = await Promise.all([
    myTwoFactorEnabled(db, authSession.user.id),
    listMySessions(db, authSession.user.id),
  ]);
  return (
    <SecurityScreen
      twoFactorEnabled={twoFactorEnabled}
      currentSessionId={authSession.session.id}
      sessions={sessions.map((row) => ({
        id: row.id,
        userAgent: row.userAgent,
        ipAddress: row.ipAddress,
        startedAt: formatStartedAt(row.createdAt),
      }))}
      startEnrollment={startTotpEnrollmentAction}
      confirmEnrollment={confirmTotpEnrollmentAction}
      disableTwoFactor={disableTotpAction}
      revokeSession={revokeSessionAction}
    />
  );
}

/** The row's start, formatted for reading: "2026-12-11 07:20 UTC". */
function formatStartedAt(createdAt: Date): string {
  const formatted = createdAt.toISOString();
  return `${formatted.slice(0, 4)}-${formatted.slice(5, 7)}-${formatted.slice(8, 10)} ${formatted.slice(11, 16)} UTC`;
}
