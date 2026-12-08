import { pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

/**
 * Minimal table proving the drizzle-kit generate → migrate → check loop.
 * It carries no product meaning; the data-model package (F2) replaces it
 * with the real schema. Do not build on this table.
 */
export const schemaProbe = pgTable('schema_probe', {
  id: serial('id').primaryKey(),
  note: text('note').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
