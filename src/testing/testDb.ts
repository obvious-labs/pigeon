import { PGlite } from '@electric-sql/pglite';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '@/db/schema/schema';

export interface TestDb {
  db: PgliteDatabase<typeof schema>;
  client: PGlite;
}

/**
 * One migrated, in-process PGlite per test file (see references/testing.md).
 * Migrations run from the committed drizzle folder, so a test proves the
 * same SQL that ships. Queries accept this handle or the app's PigeonDb;
 * both speak the same query builder.
 */
export async function testDb(): Promise<TestDb> {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: 'drizzle' });
  return { db, client };
}
