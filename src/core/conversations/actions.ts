/**
 * The person-driven conversation actions (W-16, W-17, W-18): snooze, mark
 * done, reopen, move and assign. The data-access layer owns the SQL and
 * already writes the activity log line; these wrappers are the core
 * vocabulary the edges call, so no page reaches into data-access itself.
 */
import {
  assignConversation,
  markConversationDone,
  moveConversation,
  reopenConversation,
  snoozeConversation,
  createLoopIn,
} from '@/data-access/inbox';

import type { AnyDb } from '@/data-access/types';

/**
 * What these wrappers hand back: whether the row was there to act on. A
 * missing id (another workspace's, or a stale screen) is `not_found`. The
 * edges wrap it in the one ActionResult envelope.
 */
export type ConversationActionOutcome = 'done' | 'not_found';

export async function snooze(
  db: AnyDb,
  input: { organizationId: string; conversationId: string; until: Date; userId: string },
): Promise<ConversationActionOutcome> {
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
): Promise<ConversationActionOutcome> {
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
): Promise<ConversationActionOutcome> {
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
): Promise<ConversationActionOutcome> {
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
): Promise<ConversationActionOutcome> {
  const row = await assignConversation(db, {
    organizationId: input.organizationId,
    conversationId: input.conversationId,
    assignedToId: input.assignedToId,
    assignedById: input.userId,
  });
  return row ? 'done' : 'not_found';
}

/**
 * Loop a teammate in (W-38): the act is recorded with who looped them in;
 * nobody is emailed. An already looped-in teammate is a no-op.
 */
export async function loopInTeammate(
  db: AnyDb,
  input: {
    organizationId: string;
    conversationId: string;
    loopedInUserId: string;
    actorUserId: string;
  },
): Promise<'created' | 'looped_in' | 'already' | 'not_found'> {
  return createLoopIn(db, {
    organizationId: input.organizationId,
    conversationId: input.conversationId,
    loopedInUserId: input.loopedInUserId,
    actorUserId: input.actorUserId,
  });
}
