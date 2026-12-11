'use server';

/**
 * The security log's server actions (issue #331): the Show older control's
 * page. A read, not a mutation: no revalidation, so the rows the owner has
 * already scrolled through stay on the screen and the page appends. The
 * owner gate (decision 0031) decides before anything is read, and the
 * query scopes to the signed-in workspace, so a cursor can never pull
 * another workspace's rows.
 */
import { headers } from 'next/headers';
import { z } from 'zod';

import { requireOwnerContext } from '@/auth/workspace';
import { actionInputFail, actionOk, type ActionResult } from '@/core/shared/action-result';
import { ActivityCursorInput, listSecurityEvents, nextActivityCursor } from '@/core/security/data';
import { viewerTimeZoneFromHeader } from '@/core/shared/viewer-zone';
import { toSecurityEventView, type SecurityEventPage } from '@/features/security/view';

export async function loadOlderSecurityEventsAction(
  rawCursor: string,
): Promise<ActionResult<SecurityEventPage>> {
  const parsed = z.object({ cursor: ActivityCursorInput }).safeParse({ cursor: rawCursor });
  if (!parsed.success) {
    return actionInputFail();
  }
  const { db, organizationId } = await requireOwnerContext();
  // TZ-1: the older pages' clocks answer to the same zone the first page
  // drew (the viewer's header), not the server's runtime.
  const timeZone = viewerTimeZoneFromHeader((await headers()).get('x-vercel-ip-timezone'));
  const rows = await listSecurityEvents(db, organizationId, parsed.data.cursor);
  return actionOk({
    // The arrow, not a bare map(toSecurityEventView): the array index
    // would otherwise land in the mapper's timeZone parameter (TZ-1).
    // A row outside the closed vocabulary renders as nothing and drops.
    rows: rows
      .map((row) => toSecurityEventView(row, timeZone))
      .filter((row): row is NonNullable<typeof row> => row !== null),
    nextCursor: nextActivityCursor(rows.map((row) => row.event)),
  });
}
