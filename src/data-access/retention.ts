/**
 * The retention window's data access (issue #332): which workspaces have
 * a window on, the one sweep that deletes completed conversations past
 * their window, and the write that turns the window on or off. Every
 * sweep and every change records its security event (issue #331) in the
 * same transaction; a sweep that deletes nothing records nothing. The
 * event's words come in from the caller, the way the deletion and
 * erasure acts pass theirs.
 */
import { and, eq, isNotNull, lt } from 'drizzle-orm';

import { conversation, organization } from '@/db/schema';
import { recordSecurityEvent } from '@/data-access/security-events';
import type { AnyDb } from '@/data-access/types';

/** The workspaces with a retention window on, with each window's days. */
export async function listRetentionWorkspaces(
  db: AnyDb,
): Promise<Array<{ organizationId: string; name: string; retentionDays: number }>> {
  const rows = await db
    .select({
      organizationId: organization.id,
      name: organization.name,
      retentionDays: organization.retentionDays,
    })
    .from(organization)
    .where(isNotNull(organization.retentionDays));
  // The where clause leaves the column's type nullable; the rows are not.
  return rows.flatMap((row) =>
    row.retentionDays === null
      ? []
      : [{ organizationId: row.organizationId, name: row.name, retentionDays: row.retentionDays }],
  );
}

export type RetentionSweepResult = { deleted: 0 } | { deleted: number; eventId: string };

/**
 * One workspace's sweep: the completed conversations older than the
 * window's days go, and their deletion is recorded through the #331
 * recorder in the same transaction — a failed recording rolls the
 * deletions back. The caller builds the event's words, so it knows the
 * count only through the callback. A sweep that finds nothing past the
 * window deletes nothing and records nothing: the log says what left,
 * not that a clock ticked.
 */
export async function sweepRetentionForWorkspace(
  db: AnyDb,
  input: {
    organizationId: string;
    retentionDays: number;
    actorUserId: string | null;
    buildDetail: (deleted: number) => string;
  },
): Promise<RetentionSweepResult> {
  const cutoff = new Date(Date.now() - input.retentionDays * 24 * 60 * 60 * 1000);
  const staleWhere = and(
    eq(conversation.organizationId, input.organizationId),
    eq(conversation.status, 'done'),
    lt(conversation.doneAt, cutoff),
  );
  return db.transaction(async (tx) => {
    const stale = await tx.select({ id: conversation.id }).from(conversation).where(staleWhere);
    if (stale.length === 0) {
      return { deleted: 0 };
    }
    await tx.delete(conversation).where(staleWhere);
    const event = await recordSecurityEvent(tx, {
      organizationId: input.organizationId,
      action: 'retention_swept',
      detail: input.buildDetail(stale.length),
      actorUserId: input.actorUserId,
    });
    return { deleted: stale.length, eventId: event.id };
  });
}

/**
 * The owner's write: the window goes on, changes, or goes off (null),
 * and the change records its event in the same transaction — the log
 * answers who moved this with the actor, the same as every setting.
 * The event's words come in from the caller.
 */
export async function setRetentionDays(
  db: AnyDb,
  input: {
    organizationId: string;
    days: number | null;
    actorUserId: string;
    detail: string;
  },
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .update(organization)
      .set({ retentionDays: input.days })
      .where(eq(organization.id, input.organizationId));
    await recordSecurityEvent(tx, {
      organizationId: input.organizationId,
      action: 'retention_changed',
      detail: input.detail,
      actorUserId: input.actorUserId,
    });
  });
}
