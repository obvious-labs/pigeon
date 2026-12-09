/**
 * Flocks (track 11): one problem hurting several customers, with issue links
 * and return-flight records. Also the house rules Ami follows (W-44) and
 * Ami's hunches (K-2, K-3).
 */
import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { type FlockStatus, type IssueStatus } from '@/core/shared/enums';
import { organization, user } from './auth';
import { conversation } from './inbox';

/**
 * A flock: "Export to CSV fails on Safari", 41 people (K-1).
 * status: in_the_air | landed | dismissed
 */
export const flock = pgTable(
  'flock',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    status: text('status').$type<FlockStatus>().notNull().default('in_the_air'),
    /** Ami's hunch raised this flock (K-2); null when a person made it. */
    hunchMessage: text('hunch_message'),
    /**
     * The problem's fingerprint (K-5): set from the hunch when Ami made the
     * flock, derived from the title when a person did. A new message whose
     * words match this fingerprint joins the flock once per person.
     */
    fingerprint: text('fingerprint'),
    dismissedAt: timestamp('dismissed_at', { withTimezone: true }),
    landedAt: timestamp('landed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('flock_org_status_idx').on(table.organizationId, table.status)],
);

/**
 * A customer conversation joined to a flock. The count goes up once per
 * person, not once per message (K-5), so the pair is unique.
 */
export const flockMember = pgTable(
  'flock_member',
  {
    id: text('id').primaryKey(),
    flockId: text('flock_id')
      .notNull()
      .references(() => flock.id, { onDelete: 'cascade' }),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => conversation.id, { onDelete: 'cascade' }),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('flock_member_unique').on(table.flockId, table.conversationId)],
);

/**
 * The linked GitHub issue (K-6): one issue per flock, with its status.
 */
export const flockIssue = pgTable(
  'flock_issue',
  {
    id: text('id').primaryKey(),
    flockId: text('flock_id')
      .notNull()
      .references(() => flock.id, { onDelete: 'cascade' }),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    repo: text('repo').notNull(),
    issueNumber: integer('issue_number').notNull(),
    issueStatus: text('issue_status').$type<IssueStatus>().notNull(),
    linkedById: text('linked_by_id').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('flock_issue_unique').on(table.flockId)],
);

/**
 * Return flight (K-7 to K-12): armed once an issue is linked, switchable,
 * and its send record says how many notes went out and how many failed.
 */
export const flockReturnFlight = pgTable(
  'flock_return_flight',
  {
    id: text('id').primaryKey(),
    flockId: text('flock_id')
      .notNull()
      .references(() => flock.id, { onDelete: 'cascade' }),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    armed: boolean('armed').notNull().default(true),
    /** Preview of the note each customer gets (K-8). */
    notePreview: text('note_preview'),
    /** flock_landed | partial | update_sent */
    outcome: text('outcome'),
    failedCount: integer('failed_count').notNull().default(0),
    sentById: text('sent_by_id').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('flock_return_flight_flock_idx').on(table.flockId)],
);

/**
 * One personal note sent to one flock member (K-9): once per person, on the
 * channel they used.
 */
export const flockReturnFlightNote = pgTable(
  'flock_return_flight_note',
  {
    id: text('id').primaryKey(),
    returnFlightId: text('return_flight_id')
      .notNull()
      .references(() => flockReturnFlight.id, { onDelete: 'cascade' }),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => conversation.id, { onDelete: 'cascade' }),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    channel: text('channel').notNull(),
    delivered: boolean('delivered').notNull().default(false),
    /** Why a note was not delivered (K-11's list), null when delivered. */
    failureReason: text('failure_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('flock_return_flight_note_unique').on(table.returnFlightId, table.conversationId),
  ],
);

/**
 * The Return flight's own log (K-7): every arm, disarm, landing and update
 * is one append-only row. The card reads it back as the change history.
 */
export const flockReturnFlightEvent = pgTable(
  'flock_return_flight_event',
  {
    id: text('id').primaryKey(),
    returnFlightId: text('return_flight_id')
      .notNull()
      .references(() => flockReturnFlight.id, { onDelete: 'cascade' }),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    /** armed | disarmed | landed | update_sent */
    event: text('event').notNull(),
    detail: text('detail'),
    actorUserId: text('actor_user_id').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('flock_return_flight_event_rf_idx').on(table.returnFlightId, table.createdAt)],
);

/**
 * A hunch Ami raised (K-2, K-3): at least 3 different customers describing
 * the same problem. Dismissing it once means Ami never raises it again, so
 * the fingerprint is kept.
 */
export const flockHunch = pgTable(
  'flock_hunch',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    fingerprint: text('fingerprint').notNull(),
    sampleSize: integer('sample_size').notNull(),
    /** The conversations the hunch's sample came from (K-2's "Make it a flock"). */
    sampleConversationIds: text('sample_conversation_ids').array(),
    /**
     * The distinct customers behind the sample (K-3 counts people, not
     * messages): the number the threshold is judged on, kept beside the
     * sample so the banner can say "from four different teams".
     */
    customerCount: integer('customer_count').notNull().default(0),
    flockId: text('flock_id').references(() => flock.id, { onDelete: 'set null' }),
    dismissedAt: timestamp('dismissed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('flock_hunch_fingerprint_unique').on(table.organizationId, table.fingerprint),
  ],
);

/**
 * A house rule in plain words (W-44): one sentence, up to 200 characters,
 * at most 20 per workspace.
 */
export const houseRule = pgTable(
  'house_rule',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    createdById: text('created_by_id').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('house_rule_org_idx').on(table.organizationId, table.createdAt)],
);

/**
 * A flock-wide update (K-12): the words a person sent to every member of the
 * flock, kept so the detail card can quote the text and say who sent it and
 * how many people it reached. Append-only; the per-person ledger lives in
 * flock_return_flight_note.
 */
export const flockUpdate = pgTable(
  'flock_update',
  {
    id: text('id').primaryKey(),
    flockId: text('flock_id')
      .notNull()
      .references(() => flock.id, { onDelete: 'cascade' }),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    sentById: text('sent_by_id').references(() => user.id, { onDelete: 'set null' }),
    sentByName: text('sent_by_name').notNull(),
    toldCount: integer('told_count').notNull().default(0),
    failedCount: integer('failed_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('flock_update_flock_idx').on(table.flockId, table.createdAt)],
);
