/**
 * The workspace security event log (issue #331): one append-only record of
 * who signed in, what changed memberships, roles, sign-in policy, connector
 * connections and Ami's reading scope. The activity_log's discipline holds
 * here too: an insert through the one writer function, never an update or
 * delete, and the action vocabulary is a closed set (src/core/security/events.ts).
 */
import { index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

import { organization, user } from './auth';

export const securityEvent = pgTable(
  'security_event',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    /** The closed event set, in core/security/events.ts. */
    action: text('action').notNull(),
    /** The one human-readable sentence the log screen draws. */
    detail: text('detail').notNull(),
    /** The person who acted; null when the log cannot name one. */
    actorUserId: text('actor_user_id').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('security_event_org_idx').on(table.organizationId, table.createdAt)],
);

export type SecurityEventEntry = typeof securityEvent.$inferSelect;
export type NewSecurityEvent = typeof securityEvent.$inferInsert;
