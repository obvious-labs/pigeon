import type { Metadata } from 'next';
import { headers } from 'next/headers';

import { Card } from '@design/components/Card';

import { requireOwnerContext, RoleRefusedError, SeatLockedError } from '@/auth/workspace';
import { listSecurityEvents, nextActivityCursor } from '@/core/security/data';
import { viewerTimeZoneFromHeader } from '@/core/shared/viewer-zone';
import { SecurityLogScreen } from '@/features/security/SecurityLogScreen';
import { toSecurityEventView } from '@/features/security/view';

import { loadOlderSecurityEventsAction } from './actions';

export const metadata: Metadata = { title: 'Security log' };

/** The member's honest refusal: the log is the workspace owner's view. */
function OwnerOnlyCard() {
  return (
    <section className="security-log" aria-label="Security log">
      <h1 className="pg-t-page">Security log</h1>
      <Card>
        <p className="security-log-empty">
          Only the workspace&apos;s owner can view the security log.
        </p>
      </Card>
    </section>
  );
}

/**
 * The workspace security log (issue #331): every recorded security event,
 * newest first, paged 30 rows at a time. The owner gate (decision 0031)
 * decides before anything is read: a member gets the refusal card, and the
 * Show older action refuses server-side with the same gate either way.
 */
export default async function SecurityLogPage() {
  let context: Awaited<ReturnType<typeof requireOwnerContext>>;
  try {
    context = await requireOwnerContext();
  } catch (error) {
    if (error instanceof RoleRefusedError || error instanceof SeatLockedError) {
      return <OwnerOnlyCard />;
    }
    throw error;
  }
  // TZ-1: the first page's clocks read the viewer's header zone, the zone
  // the client leaf starts from so hydration matches.
  const timeZone = viewerTimeZoneFromHeader((await headers()).get('x-vercel-ip-timezone'));
  const rows = await listSecurityEvents(context.db, context.organizationId);
  return (
    <SecurityLogScreen
      timeZone={timeZone}
      initialRows={rows
        .map((row) => toSecurityEventView(row, timeZone))
        .filter((row): row is NonNullable<typeof row> => row !== null)}
      initialCursor={nextActivityCursor(rows.map((row) => row.event))}
      loadOlder={loadOlderSecurityEventsAction}
    />
  );
}
