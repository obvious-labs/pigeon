/**
 * The live catch-up token's aggregates (W-20): counts and latest
 * timestamps per workspace, one small indexed query the poll runs every
 * few seconds. The token's shape (OD4-11 moved the SQL here; core joins
 * the pieces into the opaque string) stays core's vocabulary.
 */
import { sql } from 'drizzle-orm';

import { activityLog, conversation, message } from '@/db/schema';
import type { AnyDb } from './types';

export interface WorkspaceRevisionCounts {
  activityCount: number;
  activityLatest: string | null;
  messageCount: number;
  messageLatest: string | null;
  conversationCount: number;
  conversationLatest: string | null;
}

/**
 * One row per person or Ami action lands in the activity log (W-42) and
 * one per arrival in message, so their counts and latest timestamps move
 * on every change the screens track — actions, replies, new messages.
 * Snooze expiry is time-driven and needs no token: queue membership is
 * computed from `snoozedUntil` at read time.
 */
export async function getWorkspaceRevisionCounts(
  db: AnyDb,
  organizationId: string,
): Promise<WorkspaceRevisionCounts> {
  const rows = await db
    .select({
      activityCount: sql<number>`(select count(*) from ${activityLog} where ${activityLog.organizationId} = ${organizationId})`,
      activityLatest: sql<
        string | null
      >`(select max(${activityLog.createdAt}) from ${activityLog} where ${activityLog.organizationId} = ${organizationId})`,
      messageCount: sql<number>`(select count(*) from ${message} where ${message.organizationId} = ${organizationId})`,
      messageLatest: sql<
        string | null
      >`(select max(${message.createdAt}) from ${message} where ${message.organizationId} = ${organizationId})`,
      conversationCount: sql<number>`(select count(*) from ${conversation} where ${conversation.organizationId} = ${organizationId})`,
      conversationLatest: sql<
        string | null
      >`(select max(${conversation.lastMessageAt}) from ${conversation} where ${conversation.organizationId} = ${organizationId})`,
    })
    .from(sql`(select 1) as t`);
  const row = rows[0];
  if (!row) {
    throw new Error('revision query returned no row');
  }
  return row;
}
