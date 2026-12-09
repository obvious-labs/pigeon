/**
 * The database handle every data-access function takes. PGlite's query
 * builder and the app's postgres-js one speak the same Drizzle API, so
 * tests and production call the same functions. Transaction handles are
 * part of the union too (intake files a delivery atomically): a
 * PgTransaction extends PgDatabase, so the same functions run inside or
 * outside a transaction.
 */
import type { PgTransaction } from 'drizzle-orm/pg-core';
import type { ExtractTablesWithRelations } from 'drizzle-orm';
import type { PgliteDatabase, PgliteQueryResultHKT } from 'drizzle-orm/pglite';
import type { PostgresJsQueryResultHKT } from 'drizzle-orm/postgres-js';

import type { PigeonDb } from '@/db';
import type * as schema from '@/db/schema';

// The two handles differ only in their generics over the schema map; the
// query methods this layer uses are identical.
export type AnyDb =
  | PigeonDb
  | PgliteDatabase<typeof schema>
  | PgTransaction<
      PostgresJsQueryResultHKT,
      typeof schema,
      ExtractTablesWithRelations<typeof schema>
    >
  | PgTransaction<PgliteQueryResultHKT, typeof schema, ExtractTablesWithRelations<typeof schema>>;

/**
 * The queue filters of W-14, in the order the prototype draws the pills:
 * All / Needs you / Ami handled / Snoozed / Done. The data-access layer owns
 * the SQL reading of each; core re-exports the type as domain vocabulary.
 */
export type QueueFilter = 'all' | 'needs_you' | 'ami_handled' | 'snoozed' | 'done';
