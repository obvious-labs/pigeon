/**
 * Live catch-up (W-20) — the server half. Decision 0007 fixes Vercel's
 * serverless primitives (`after()`, cron) and rules out an always-on
 * server, so there is nothing to hold a websocket open on. Instead every
 * client polls this cheap revision token every few seconds; when the token
 * changes it refetches the lists and counts. The token reads only indexed
 * organization-scoped aggregates, so polling costs one small query.
 */
import { getWorkspaceRevisionCounts } from '@/data-access/revision';
import type { AnyDb } from '@/data-access/types';

export interface WorkspaceRevision {
  /** Opaque token; compare with strict inequality, never parse it. */
  token: string;
}

/**
 * One row per person or Ami action lands in the activity log (W-42) and
 * one per arrival in message, so their counts and latest timestamps move
 * on every change the screens track — actions, replies, new messages.
 * Snooze expiry is time-driven and needs no token: queue membership is
 * computed from `snoozedUntil` at read time.
 */
export async function getWorkspaceRevision(
  db: AnyDb,
  organizationId: string,
): Promise<WorkspaceRevision> {
  const row = await getWorkspaceRevisionCounts(db, organizationId);
  return {
    token: [
      row.activityCount,
      row.activityLatest ?? '-',
      row.messageCount,
      row.messageLatest ?? '-',
      row.conversationCount,
      row.conversationLatest ?? '-',
    ].join('|'),
  };
}
