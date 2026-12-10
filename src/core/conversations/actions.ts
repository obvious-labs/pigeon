/**
 * The person-driven conversation actions (W-16, W-17, W-18): snooze, mark
 * done, reopen, move and assign. The data-access layer owns the SQL and
 * already writes the activity log line; these wrappers are the core
 * vocabulary the edges call, so no page reaches into data-access itself.
 */
import {
  assignConversation,
  getConversation,
  getPigeonholeById,
  markConversationDone,
  moveConversation,
  reopenConversation,
  snoozeConversation,
  unassignConversation,
  unsnoozeConversation,
  createLoopIn,
} from '@/data-access/inbox';

import type { AnyDb } from '@/data-access/types';

/**
 * What these wrappers hand back: whether the row was there to act on. A
 * missing id (another workspace's, or a stale screen) is `not_found`. The
 * edges wrap it in the one ActionResult envelope.
 */
export type ConversationActionOutcome = 'done' | 'not_found';

/**
 * The canonical address of one conversation in its hole's queue (CK-1).
 * Pure so the address rule is testable on its own: the hole segment comes
 * from the server's row — hyphenated, since PR #184 made the keys so — and
 * a legacy underscore key in a pre-canonicalization row can never leak
 * into an address the client will keep.
 */
export function canonicalQueueAddress(holeNameKey: string, conversationId: string): string {
  const hole = holeNameKey === 'all' ? 'all' : holeNameKey.replace(/_/g, '-');
  return `/inbox/${hole}/${conversationId}`;
}

/**
 * The address of one conversation's current queue (CK-1), read from the
 * rows: the hole it lives in now. An action taken from a stale tab follows
 * this address after the write, instead of re-rendering the route the tab
 * happened to be on — whose old spelling or moved hole would 404. Null
 * when the conversation does not exist in the workspace.
 */
export async function queueAddressForConversation(
  db: AnyDb,
  organizationId: string,
  conversationId: string,
): Promise<string | null> {
  const row = await getConversation(db, organizationId, conversationId);
  if (!row) {
    return null;
  }
  const hole = await getPigeonholeById(db, organizationId, row.pigeonholeId);
  if (!hole) {
    return null;
  }
  return canonicalQueueAddress(hole.nameKey, row.id);
}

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

/** Unsnooze (W-17): the conversation returns to its queue at once. */
export async function unsnooze(
  db: AnyDb,
  input: { organizationId: string; conversationId: string; userId: string },
): Promise<ConversationActionOutcome> {
  const row = await unsnoozeConversation(db, {
    organizationId: input.organizationId,
    conversationId: input.conversationId,
    unsnoozedById: input.userId,
  });
  return row ? 'done' : 'not_found';
}

/** Unassign (CK-6): a mistaken assignment is not permanent. */
export async function unassign(
  db: AnyDb,
  input: { organizationId: string; conversationId: string; userId: string },
): Promise<ConversationActionOutcome> {
  const row = await unassignConversation(db, {
    organizationId: input.organizationId,
    conversationId: input.conversationId,
    unassignedById: input.userId,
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
