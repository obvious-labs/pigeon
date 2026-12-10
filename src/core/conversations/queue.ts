/**
 * Queue lists, counts and the sidebar (W-12, W-13, W-14). The main inbox
 * is every open conversation except Shooed's; a queue is one pigeonhole's.
 * Snooze needs no background job: queue membership is computed from
 * `snoozedUntil` at read time, so a snooze returns exactly when it ends.
 */
import type { AnyDb, QueueFilter } from '@/data-access/types';
import {
  countQueueRows,
  countWorkspaceConversations as countWorkspaceConversationsData,
  listQueueRows,
} from '@/data-access/queue';
import { getPigeonholeByNameKey, listPigeonholesWithCounts } from '@/data-access/inbox';
import type { QueueRowRaw } from '@/data-access/queue';

import { toConversationRow, type ConversationRow } from './rows';
import { HANDOFF_HOLE_NAME_KEY } from './visitor';

export type { QueueFilter };

/**
 * The Shooed pigeonhole is a built-in known by its key (W-13): its
 * conversations never appear in the main inbox, only in its own queue.
 */
export const SHOOED_NAME_KEY = 'shooed';

/** The Needs a human hole's id in a workspace, undefined when none exists. */
async function handoffHoleIdOf(db: AnyDb, organizationId: string): Promise<string | undefined> {
  const hole = await getPigeonholeByNameKey(db, organizationId, HANDOFF_HOLE_NAME_KEY);
  return hole?.id;
}

/** One pigeonhole as the sidebar draws it (W-12). */
export interface PigeonholeSummary {
  id: string;
  name: string;
  nameKey: string;
  color: string;
  open: number;
  /** The hole's raw autonomy level (never | no_reply | ask_first | ... ). */
  autonomy: string;
}

/** The sidebar: the main inbox's open count plus every pigeonhole (W-12). */
export interface InboxSidebar {
  /** Open conversations excluding Shooed — the prototype's "Inbox 61". */
  inboxOpen: number;
  pigeonholes: PigeonholeSummary[];
}

export async function listInboxRows(
  db: AnyDb,
  organizationId: string,
  filter: QueueFilter = 'all',
  limit?: number,
): Promise<ConversationRow[]> {
  const shooed = await getPigeonholeByNameKey(db, organizationId, SHOOED_NAME_KEY);
  const handoffHoleId = await handoffHoleIdOf(db, organizationId);
  const rows = await listQueueRows(db, {
    organizationId,
    excludePigeonholeId: shooed?.id,
    handoffPigeonholeId: handoffHoleId,
    filter,
    // The queue's SQL LIMIT (OD10-05): the page asks for a page size,
    // the database stops there.
    limit,
  });
  return rows.map((row) => toConversationRow(row, handoffHoleId));
}

export async function listPigeonholeRows(
  db: AnyDb,
  organizationId: string,
  pigeonholeId: string,
  filter: QueueFilter = 'all',
  limit?: number,
): Promise<ConversationRow[]> {
  const handoffHoleId = await handoffHoleIdOf(db, organizationId);
  const rows: QueueRowRaw[] = await listQueueRows(db, {
    organizationId,
    pigeonholeId,
    handoffPigeonholeId: handoffHoleId,
    filter,
    limit,
  });
  return rows.map((row) => toConversationRow(row, handoffHoleId));
}

export async function countInboxRows(
  db: AnyDb,
  organizationId: string,
  filter: QueueFilter = 'all',
): Promise<number> {
  const shooed = await getPigeonholeByNameKey(db, organizationId, SHOOED_NAME_KEY);
  return countQueueRows(db, {
    organizationId,
    excludePigeonholeId: shooed?.id,
    handoffPigeonholeId: await handoffHoleIdOf(db, organizationId),
    filter,
  });
}

export async function countPigeonholeRows(
  db: AnyDb,
  organizationId: string,
  pigeonholeId: string,
  filter: QueueFilter = 'all',
): Promise<number> {
  return countQueueRows(db, {
    organizationId,
    pigeonholeId,
    handoffPigeonholeId: await handoffHoleIdOf(db, organizationId),
    filter,
  });
}

/**
 * Day one (woc_empty1, woc_empty2): whether the workspace has ever held a
 * conversation — the one test the day-one screens make. Re-exported from
 * the data layer so the core module stays the app's only door to it.
 */
export async function countWorkspaceConversations(
  db: AnyDb,
  organizationId: string,
): Promise<number> {
  return countWorkspaceConversationsData(db, organizationId);
}

export async function getInboxSidebar(db: AnyDb, organizationId: string): Promise<InboxSidebar> {
  const holes = await listPigeonholesWithCounts(db, organizationId);
  const pigeonholes: PigeonholeSummary[] = holes.map(({ hole, open }) => ({
    id: hole.id,
    name: hole.name,
    nameKey: hole.nameKey,
    color: hole.color,
    open,
    autonomy: hole.autonomy,
  }));
  const inboxOpen = pigeonholes
    .filter((hole) => hole.nameKey !== SHOOED_NAME_KEY)
    .reduce((sum, hole) => sum + hole.open, 0);
  return { inboxOpen, pigeonholes };
}
