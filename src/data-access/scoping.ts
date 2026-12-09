/**
 * Shared scoping fragments: the WHERE and JOIN pieces every workspace-scoped
 * query is built from. Each is defined exactly once — a drift here is a
 * tenancy bug everywhere — and queries compose them instead of inlining
 * their own copy (audit, reuse: scoping fragments inlined ~122 times).
 */
import { asc, desc, eq, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core';

import { amiDraft, conversation, member, user } from '@/db/schema';
import type { AnyDb } from './types';

/** Queue membership: not done, and not snoozed into the future (W-14, W-17). */
export const inQueue = sql`(${conversation.status} <> 'done') and (
  ${conversation.snoozedUntil} is null or ${conversation.snoozedUntil} <= now()
)`;

/** A table row scoped to its workspace by primary key. */
export function scopedById(
  table: { organizationId: AnyPgColumn; id: AnyPgColumn },
  organizationId: string,
  id: string,
): SQL {
  return sql`${table.organizationId} = ${organizationId} and ${table.id} = ${id}`;
}

/** A workspace-scoped row lookup came up empty: the id is foreign or stale. */
export class RowNotFoundError extends Error {
  constructor(entity: string, id: string) {
    super(`${entity} ${id} does not exist in this workspace`);
    this.name = 'RowNotFoundError';
  }
}

/**
 * The one row of a workspace-scoped table by id, or a loud not-found — for
 * callers that cannot do anything useful with a silent no-op.
 */
export async function requireScopedRow<
  T extends { organizationId: AnyPgColumn; id: AnyPgColumn } & PgTable,
>(
  db: AnyDb,
  table: T,
  entity: string,
  organizationId: string,
  id: string,
): Promise<T['$inferSelect']> {
  const rows = await db
    .select()
    .from(table as PgTable)
    .where(scopedById(table, organizationId, id))
    .limit(1);
  const row = rows[0] as T['$inferSelect'] | undefined;
  if (!row) {
    throw new RowNotFoundError(entity, id);
  }
  return row;
}

/** The draft→conversation join: a draft is scoped through its conversation. */
export const draftConversationJoin = eq(amiDraft.conversationId, conversation.id);

/** The member↔user join: the person behind a membership row. */
export const memberUserJoin = eq(member.userId, user.id);

/**
 * Which workspace is "theirs" when a person holds several (OD-9 S-4,
 * decision 0020): the newest membership wins — the workspace whose invite
 * they accepted last is where they land next. The member id breaks ties
 * deterministically for memberships minted in the same instant, and every
 * resolver must order by this same fragment or two screens can disagree
 * about which workspace is primary (W-76's one-rule).
 */
export function newestMembershipFirst(): SQL[] {
  return [desc(member.createdAt), asc(member.id)];
}
