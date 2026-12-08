import { sql } from 'drizzle-orm';

import type { PigeonDb } from '@/db';

/**
 * The health check's single question: does the database answer a trivial
 * select? Resolves when it does; rejects with the database's own error when
 * it does not, so the caller decides what a failed check means.
 */
export function pingDatabase(db: PigeonDb): Promise<unknown> {
  return db.execute(sql`select 1`);
}
