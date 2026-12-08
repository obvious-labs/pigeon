/**
 * The database handle every data-access function takes. PGlite's query
 * builder and the app's postgres-js one speak the same Drizzle API, so
 * tests and production call the same functions.
 */
import type { PgliteDatabase } from 'drizzle-orm/pglite';

import type { PigeonDb } from '@/db';
import type * as schema from '@/db/schema';

// The two handles differ only in their generics over the schema map; the
// query methods this layer uses are identical.
export type AnyDb = PigeonDb | PgliteDatabase<typeof schema>;
