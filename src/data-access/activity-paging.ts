/**
 * One paging pattern for the activity logs: the workspace
 * feed and the per-conversation log both page `ACTIVITY_PAGE_SIZE` rows at
 * a time, newest first, keyed by (createdAt, id) so rows written in the
 * same second never duplicate or skip across a page boundary. The cursor
 * is the page's last row, carried to the next read as one opaque string.
 */
import { and, eq, lt, or, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { z } from 'zod';

import { activityLog } from '@/db/schema';

/** Rows per page for both activity logs — the feed's former default 30. */
export const ACTIVITY_PAGE_SIZE = 30;

/** The last row of the page just shown: the keyset's position. */
export interface ActivityCursor {
  createdAt: Date;
  id: string;
}

/**
 * The rows strictly older than the cursor, in the same (createdAt desc,
 * id desc) order the log queries sort by. The id tie-break matters only
 * for rows sharing a timestamp: those are ordered by id, so the strict
 * comparisons below reproduce the ordering exactly — no row appears on
 * two pages, none falls between them.
 *
 * Table-agnostic so the security event log pages with the same pattern
 * (issue #331); the activity log's wrapper below keeps the old shape.
 */
export function olderThanCursorIn(
  columns: { createdAt: AnyPgColumn; id: AnyPgColumn },
  cursor: ActivityCursor,
): SQL {
  // `or` with two always-defined operands is always a condition.
  return or(
    lt(columns.createdAt, cursor.createdAt),
    and(eq(columns.createdAt, cursor.createdAt), lt(columns.id, cursor.id)),
  ) as SQL;
}

/** The same window, bound to the activity log's columns. */
export function olderThanCursor(cursor: ActivityCursor): SQL {
  return olderThanCursorIn(activityLog, cursor);
}

/** The opaque cursor string for a page's last row (`<iso millis>::<id>`). */
export function encodeActivityCursor(last: ActivityCursor): string {
  return `${last.createdAt.toISOString()}::${last.id}`;
}

/** The cursor string's schema: `<iso millis>::<id>`, decoded or refused. */
export const ActivityCursorInput = z.string().transform((raw, ctx) => {
  const [at, id] = raw.split('::');
  const createdAt = at ? new Date(at) : null;
  if (!id || !createdAt || Number.isNaN(createdAt.getTime())) {
    ctx.addIssue({ code: 'custom', message: 'Malformed activity cursor' });
    return z.NEVER;
  }
  return { createdAt, id } satisfies ActivityCursor;
});

/** The cursor behind an opaque string, or null when it is not one. */
export function decodeActivityCursor(raw: string): ActivityCursor | null {
  const parsed = ActivityCursorInput.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/**
 * The cursor to the next older page, or null when the rows just read are
 * the end of the log: a page shorter than the page size is the honest
 * signal, so the UI shows the end state instead of a button that would
 * come back empty.
 */
export function nextActivityCursor(
  rows: Array<{ createdAt: Date; id: string }>,
  pageSize: number = ACTIVITY_PAGE_SIZE,
): string | null {
  const last = rows.length === pageSize ? rows[rows.length - 1] : undefined;
  return last ? encodeActivityCursor(last) : null;
}
