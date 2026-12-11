/**
 * The security event log's data access (issue #331): the one append-only
 * writer and the paged read, mirroring the activity_log's discipline.
 * There is deliberately no update or delete here: the log is append only,
 * and any UPDATE or DELETE against it is a defect. Pages ride the same
 * keyset pattern as the activity logs, so rows written in the same second
 * never duplicate or skip across a page boundary.
 */
import { and, desc, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';

import { ACTIVITY_PAGE_SIZE, olderThanCursorIn, type ActivityCursor } from './activity-paging';
import { securityEvent, user } from '@/db/schema';
import type { SecurityEventEntry } from '@/db/schema';
import type { AnyDb } from './types';

/** The event log's insert input: the caller supplies everything but the id. */
export type NewSecurityEventInput = Pick<
  SecurityEventEntry,
  'organizationId' | 'action' | 'detail' | 'actorUserId'
>;

/**
 * Append one line to the security event log (issue #331). The id is always
 * generated here; the schema has no DB-side defaults. Call it inside the
 * same transaction as the action it records, the way recordActivity's
 * callers do for the activity log.
 */
export async function recordSecurityEvent(
  db: AnyDb,
  event: NewSecurityEventInput,
): Promise<SecurityEventEntry> {
  const rows = await db
    .insert(securityEvent)
    .values({ ...event, id: randomUUID() })
    .returning();
  const inserted = rows[0];
  if (!inserted) {
    throw new Error('security event insert returned no row');
  }
  return inserted;
}

/** The log's row, with the acting person's name when the log can name one. */
export interface SecurityEventRow {
  event: SecurityEventEntry;
  actorName: string | null;
}

/**
 * The workspace's security events, newest first, paged one
 * `ACTIVITY_PAGE_SIZE` page at a time: the `cursor` marks where the next
 * older page starts. The workspace scope stays first: the compound keyset
 * can never pull another workspace's rows.
 */
export async function listSecurityEvents(
  db: AnyDb,
  organizationId: string,
  cursor: ActivityCursor | null = null,
  limit = ACTIVITY_PAGE_SIZE,
): Promise<SecurityEventRow[]> {
  return db
    .select({ event: securityEvent, actorName: user.name })
    .from(securityEvent)
    .leftJoin(user, eq(securityEvent.actorUserId, user.id))
    .where(
      and(
        eq(securityEvent.organizationId, organizationId),
        cursor ? olderThanCursorIn(securityEvent, cursor) : undefined,
      ),
    )
    .orderBy(desc(securityEvent.createdAt), desc(securityEvent.id))
    .limit(limit);
}
