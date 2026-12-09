/**
 * The person-driven conversation actions (W-16, W-17, W-18): snooze, mark
 * done, reopen, move and assign. The data-access layer owns the SQL and
 * already writes
 * the activity log line; these wrappers are the core vocabulary the edges
 * call, so no page reaches into data-access itself.
 */
import {
  assignConversation,
  markConversationDone,
  moveConversation,
  reopenConversation,
  snoozeConversation,
} from '@/data-access/inbox';

import type { AnyDb } from '@/data-access/types';

/** A missing id (another workspace's, or a stale screen) returns false. */
export type ActionResult = 'done' | 'not_found';

export async function snooze(
  db: AnyDb,
  input: { organizationId: string; conversationId: string; until: Date; userId: string },
): Promise<ActionResult> {
  const row = await snoozeConversation(db, {
    organizationId: input.organizationId,
    conversationId: input.conversationId,
    until: input.until,
    snoozedById: input.userId,
  });
  return row ? 'done' : 'not_found';
}

export async function markDone(
  db: AnyDb,
  input: { organizationId: string; conversationId: string; userId: string },
): Promise<ActionResult> {
  const row = await markConversationDone(db, {
    organizationId: input.organizationId,
    conversationId: input.conversationId,
    doneById: input.userId,
  });
  return row ? 'done' : 'not_found';
}

export async function reopen(
  db: AnyDb,
  input: { organizationId: string; conversationId: string; userId: string },
): Promise<ActionResult> {
  const row = await reopenConversation(db, {
    organizationId: input.organizationId,
    conversationId: input.conversationId,
    reopenedById: input.userId,
  });
  return row ? 'done' : 'not_found';
}

export async function move(
  db: AnyDb,
  input: {
    organizationId: string;
    conversationId: string;
    pigeonholeId: string;
    userId: string;
  },
): Promise<ActionResult> {
  const row = await moveConversation(db, {
    organizationId: input.organizationId,
    conversationId: input.conversationId,
    pigeonholeId: input.pigeonholeId,
    movedById: input.userId,
  });
  return row ? 'done' : 'not_found';
}

export async function assign(
  db: AnyDb,
  input: {
    organizationId: string;
    conversationId: string;
    assignedToId: string;
    userId: string;
  },
): Promise<ActionResult> {
  const row = await assignConversation(db, {
    organizationId: input.organizationId,
    conversationId: input.conversationId,
    assignedToId: input.assignedToId,
    assignedById: input.userId,
  });
  return row ? 'done' : 'not_found';
}
