import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { getEnv } from '@/env';
import * as schema from './schema/schema';

/** The database handle passed into core queries. Created lazily on first use; never at import. */
export type PigeonDb = ReturnType<typeof drizzle<typeof schema>>;

let handle: PigeonDb | undefined;

export function getDb(): PigeonDb {
  handle ??= drizzle(postgres(getEnv().databaseUrl), { schema });
  return handle;
}
