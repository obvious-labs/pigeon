/**
 * The retention window (issue #332): the owner's choice of days, the
 * words the settings card draws, and the daily sweep that deletes
 * completed conversations older than the window. Off is the default:
 * nothing is ever deleted on a clock until an owner sets a number.
 */
import {
  listRetentionWorkspaces,
  setRetentionDays as writeRetentionDays,
  sweepRetentionForWorkspace,
  type RetentionSweepResult,
} from '@/data-access/retention';
import { retentionChangedDetail, retentionSweptDetail } from '@/core/security/events';
import type { AnyDb } from '@/data-access/types';

/** The smallest window: a day. */
export const RETENTION_MIN_DAYS = 1;
/** The largest window: ten years. */
export const RETENTION_MAX_DAYS = 3650;

/** The settings card's title. */
export const RETENTION_TITLE = 'Retention';

/**
 * The settings card's body: what the window does, that it is off unless
 * the owner turns it on, and that the deletions are permanent.
 */
export function retentionWords(): string {
  return (
    'Completed conversations older than the window are deleted once a day. ' +
    'The window is off unless you set it: nothing is deleted on a clock. ' +
    'Deletion is permanent, and the sweep records what left in the security log.'
  );
}

/** The card's off choice, and the window choices the owner picks between. */
export const RETENTION_OFF_CHOICE = 'Keep completed conversations until deleted';
export const RETENTION_CHOICES = [30, 60, 90, 180, 365] as const;

/** The on label's words: "Delete completed conversations after 30 days". */
export function retentionChoiceLabel(days: number): string {
  return `Delete completed conversations after ${days} days`;
}

/** The on/off state one card renders, derived from the stored days. */
export function retentionState(days: number | null): { on: boolean; days: number | null } {
  return { on: days !== null, days };
}

export type RetentionChangeResult =
  { ok: true; days: number | null } | { ok: false; code: 'range' };

/**
 * The owner's write: the window on (a whole number of days in range) or
 * off (null). The event goes through the #331 recorder in the same
 * transaction, so the log answers who moved this.
 */
export async function changeRetention(
  db: AnyDb,
  input: { organizationId: string; days: number | null; actorUserId: string },
): Promise<RetentionChangeResult> {
  if (
    input.days !== null &&
    (!Number.isInteger(input.days) ||
      input.days < RETENTION_MIN_DAYS ||
      input.days > RETENTION_MAX_DAYS)
  ) {
    return { ok: false, code: 'range' };
  }
  await writeRetentionDays(db, {
    organizationId: input.organizationId,
    days: input.days,
    actorUserId: input.actorUserId,
    detail: retentionChangedDetail(input.days),
  });
  return { ok: true, days: input.days };
}

/**
 * The daily sweep: every workspace with a window on gets its pass.
 * One workspace's failure does not stop the others; the route reports
 * each workspace's outcome so the response says what happened.
 */
export async function sweepRetentionEverywhere(db: AnyDb): Promise<{
  swept: Array<{ organizationId: string; result: RetentionSweepResult }>;
}> {
  const workspaces = await listRetentionWorkspaces(db);
  const swept: Array<{ organizationId: string; result: RetentionSweepResult }> = [];
  for (const workspace of workspaces) {
    const result = await sweepRetentionForWorkspace(db, {
      organizationId: workspace.organizationId,
      retentionDays: workspace.retentionDays,
      actorUserId: null,
      buildDetail: (deleted) => retentionSweptDetail(workspace.retentionDays, deleted),
    });
    swept.push({ organizationId: workspace.organizationId, result });
  }
  return { swept };
}
