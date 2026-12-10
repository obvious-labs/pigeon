/**
 * Queue and list row queries: the joined shape the inbox screens render
 * (W-12, W-14, W-15). One query per list — customer, first message, active
 * draft and last reply arrive with the conversation as scalar subqueries,
 * so a 50-row queue is one round trip. Every function takes
 * `organizationId` and filters on it — scope by construction, never by
 * remembering (AGENTS.md, W-63).
 */
import { and, desc, eq, ne, sql, type SQL } from 'drizzle-orm';

import { conversation, customer, pigeonhole } from '@/db/schema';
import { inQueue } from './scoping';
import type { AnyDb, QueueFilter } from './types';

/** An active Ami draft: draft or pending_send (W-27). */
const activeDraftExists = sql`exists (
  select 1 from ami_draft d
  where d.conversation_id = ${conversation.id} and d.status in ('draft', 'pending_send')
)`;

/** Any outgoing message except Ami's holding reply (A-13, W-14): the
 * holding line promises a person, so a conversation whose only outgoing
 * message is the holding reply still needs a person — it must not read
 * as answered. The pairing is by the handoff's own stored copy
 * (holdingReplyBody): the live writer stamps the message and the handoff
 * with two separate `new Date()` calls (visitor.ts fileHoldingReply), so
 * the timestamps never match in production — only the seed's do. The
 * body is the identity the writer itself stores. */
const outgoingExists = sql`exists (
  select 1 from message m
  where m.conversation_id = ${conversation.id} and m.direction = 'outgoing'
    and not exists (
      select 1 from handoff h
      where h.conversation_id = ${conversation.id}
        and h.holding_reply_body is not null
        and h.holding_reply_body = m.body
        and m.sent_by_type = 'ami'
    )
)`;

/** Who sent the last outgoing message (W-15 chips): 'ami' or 'user'. */
const lastOutgoingSender = sql<string | null>`(
  select m.sent_by_type from message m
  where m.conversation_id = ${conversation.id} and m.direction = 'outgoing'
  order by m.created_at desc limit 1
)`;

/** The person who sent the last outgoing message, by name (U-21 chips). */
const lastOutgoingSenderName = sql<string | null>`(
  select u.name from message m
  join "user" u on u.id = m.sent_by_user_id
  where m.conversation_id = ${conversation.id} and m.direction = 'outgoing'
  order by m.created_at desc limit 1
)`;

/**
 * Whether the last outgoing message is a holding line (AL-7): true only
 * when the newest reply is Ami's step-back note, so the chip can say so
 * instead of claiming a send. Null when nothing outgoing exists at all.
 */
const lastOutgoingIsHolding = sql<boolean | null>`(
  select m.is_holding_reply from message m
  where m.conversation_id = ${conversation.id} and m.direction = 'outgoing'
  order by m.created_at desc limit 1
)`;

/** The thread's first message body — the snippet a row shows (W-15). */
const firstMessageBody = sql<string | null>`(
  select m.body from message m
  where m.conversation_id = ${conversation.id}
  order by m.created_at asc limit 1
)`;

/** One conversation as the queue renders it, before core maps on the chip. */
export interface QueueRowRaw {
  conversation: typeof conversation.$inferSelect;
  customerName: string;
  messageStart: string | null;
  hasActiveDraft: boolean;
  /** The raw SQL value; core narrows it to 'ami' | 'user' | null. */
  lastOutgoingSender: string | null;
  /** The sender's name, when that reply was a person's (U-21). */
  lastOutgoingSenderName: string | null;
  /** True when that reply is Ami's holding line, not an answer (AL-7). */
  lastOutgoingIsHolding: boolean | null;
}

export interface QueueOptions {
  organizationId: string;
  /** One pigeonhole's queue; omit for all pigeonholes (the main inbox). */
  pigeonholeId?: string;
  /** Exclude one pigeonhole (the main inbox excludes Shooed, W-13). */
  excludePigeonholeId?: string;
  /**
   * The workspace's Needs a human hole, when resolved: the Needs you
   * filter counts a handed-off thread owed a person's reply (W-3).
   */
  handoffPigeonholeId?: string;
  filter?: QueueFilter;
  /**
   * The page size, pushed into SQL as LIMIT (OD10-05): "Show more" re-requests
   * with a larger `?limit` instead of the server serializing every row.
   * Omit for callers that need the full list.
   */
  limit?: number;
}

/** The SQL predicate for one filter pill (W-14). */
function filterPredicate(filter: QueueFilter, handoffPigeonholeId: string | undefined): SQL {
  switch (filter) {
    case 'all':
      return inQueue;
    case 'needs_you': {
      // No draft and no reply yet: nobody has touched it (W-14) — and a
      // thread handed to a person whose last outgoing is Ami's promise
      // line is still owed a person's reply: the promise is not an answer
      // (W-3). Handoff means the Needs a human hole, or a W-34 step-back
      // reason on a thread still in its sorted hole.
      const handoffOwed = sql`(${lastOutgoingSender} = 'ami' and (
        ${conversation.handoffReason} is not null
        ${
          handoffPigeonholeId !== undefined
            ? sql`or ${conversation.pigeonholeId} = ${handoffPigeonholeId}`
            : sql``
        }
      ))`;
      return sql`${inQueue} and not ${activeDraftExists} and (not ${outgoingExists} or ${handoffOwed})`;
    }
    case 'ami_handled':
      // Ami drafted a reply, or Ami's reply went out (W-14).
      return sql`${inQueue} and (${activeDraftExists} or ${lastOutgoingSender} = 'ami')`;
    case 'snoozed':
      return sql`(${conversation.status} <> 'done') and ${conversation.snoozedUntil} > now()`;
    case 'done':
      return sql`${conversation.status} = 'done'`;
  }
}

function queueWhere(options: QueueOptions): SQL {
  const parts: SQL[] = [
    eq(conversation.organizationId, options.organizationId),
    filterPredicate(options.filter ?? 'all', options.handoffPigeonholeId),
  ];
  if (options.pigeonholeId !== undefined) {
    parts.push(eq(conversation.pigeonholeId, options.pigeonholeId));
  }
  if (options.excludePigeonholeId !== undefined) {
    parts.push(sql`${conversation.pigeonholeId} <> ${options.excludePigeonholeId}`);
  }
  return and(...parts) as SQL;
}

function queueSelection() {
  return {
    conversation,
    customerName: customer.name,
    messageStart: firstMessageBody.as('message_start'),
    hasActiveDraft: sql<boolean>`${activeDraftExists}`.as('has_active_draft'),
    lastOutgoingSender: lastOutgoingSender.as('last_outgoing_sender'),
    lastOutgoingSenderName: lastOutgoingSenderName.as('last_outgoing_sender_name'),
    lastOutgoingIsHolding: lastOutgoingIsHolding.as('last_outgoing_is_holding'),
  };
}

/** Newest first, oldest tiebreak for a stable order (W-15). */
function queueOrder() {
  return [desc(conversation.lastMessageAt), desc(conversation.createdAt)];
}

export async function listQueueRows(db: AnyDb, options: QueueOptions): Promise<QueueRowRaw[]> {
  // LIMIT rides in the same SQL as the joins and predicate (OD10-05) —
  // the page size is the database's job, never a client-side slice.
  const query = db
    .select(queueSelection())
    .from(conversation)
    .innerJoin(customer, eq(customer.id, conversation.customerId))
    .where(queueWhere(options))
    .orderBy(...queueOrder());
  return options.limit === undefined ? query : query.limit(options.limit);
}

export async function countQueueRows(db: AnyDb, options: QueueOptions): Promise<number> {
  // count(*) in SQL (OD10-05): the row count is one scalar, never a
  // full id column read into the process to take its length.
  const [row] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(conversation)
    .innerJoin(customer, eq(customer.id, conversation.customerId))
    .where(queueWhere(options));
  return row?.total ?? 0;
}

/**
 * Every conversation the workspace holds (woc_empty1, woc_empty2), except
 * mail Ami shooed: a first message that landed in Shooed must not end the
 * day-one state — the inbox still shows its checklist and the Shooed row
 * reads "1 new". This is a row count, not a queue count: it deliberately
 * ignores the queue filters, and it is the one "day one" test.
 */
export async function countWorkspaceConversations(
  db: AnyDb,
  organizationId: string,
): Promise<number> {
  const shooedRows = await db
    .select({ id: pigeonhole.id })
    .from(pigeonhole)
    .where(and(eq(pigeonhole.organizationId, organizationId), eq(pigeonhole.nameKey, 'shooed')));
  const shooedId = shooedRows[0]?.id;
  const rows = await db
    .select({ id: conversation.id })
    .from(conversation)
    .where(
      and(
        eq(conversation.organizationId, organizationId),
        shooedId ? ne(conversation.pigeonholeId, shooedId) : undefined,
      ),
    );
  return rows.length;
}

/**
 * Find within one workspace only (W-19), as joined queue rows so Find can
 * render the same shape as a queue. Text matches the subject, any message
 * body or the customer's name; the body and name matches are exists
 * predicates, so the result stays one row per conversation.
 */
export async function findConversationRows(
  db: AnyDb,
  organizationId: string,
  query: string,
): Promise<QueueRowRaw[]> {
  const pattern = `%${query}%`;
  return db
    .select(queueSelection())
    .from(conversation)
    .innerJoin(customer, eq(customer.id, conversation.customerId))
    .where(
      and(
        eq(conversation.organizationId, organizationId),
        sql`(
          ${conversation.subject} ilike ${pattern}
          or exists (
            select 1 from message m
            where m.conversation_id = ${conversation.id} and m.body ilike ${pattern}
          )
          or exists (
            select 1 from customer c
            where c.id = ${conversation.customerId} and c.name ilike ${pattern}
          )
        )`,
      ),
    )
    .orderBy(...queueOrder())
    .limit(20);
}
