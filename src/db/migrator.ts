/**
 * The deploy migrator: applies pending migrations by hash, not by timestamp.
 *
 * drizzle-orm's own migrator applies a migration only when its journal
 * timestamp (`when`) is newer than the newest row already in the ledger —
 * "is anything recorded after it". That assumption breaks whenever another
 * branch's deploy shares the database: a deploy of a not-yet-merged branch
 * (OD-10 P1's 0021, Dec 9) recorded a row newer than main's 0020, so 0020
 * was skipped on every production deploy and every signed-in page died on
 * the missing `connector.gmail_backfill_ran_at` column. Matching by hash
 * instead asks "is this exact file applied", which a branch deploy cannot
 * corrupt: a main-only migration with a small timestamp still applies.
 *
 * The ledger table, row shape and the recorded `created_at` (the journal's
 * `when`) stay exactly drizzle's, so drizzle-kit and the drizzle migrator
 * family keep reading the same table. A landed migration file edited after
 * the fact gets a new hash and re-applies — a loud duplicate-column error
 * on the next deploy, never a silent skip.
 */
import { sql, type SQL } from 'drizzle-orm';
import type { MigrationMeta } from 'drizzle-orm/migrator';

/**
 * The slice of the Drizzle database handle the migrator needs — PGlite's
 * (tests) and postgres-js's (deploys) both speak it. The transaction
 * callback receives the same interface, since a PgTransaction extends
 * PgDatabase.
 */
export interface MigrationDb {
  execute(query: SQL): Promise<unknown>;
  transaction<T>(fn: (tx: MigrationDb) => Promise<T>): Promise<T>;
}

/** The migrations not yet recorded in the ledger, in journal order. */
export function pendingMigrations(
  migrations: readonly MigrationMeta[],
  appliedHashes: ReadonlySet<string>,
): MigrationMeta[] {
  return migrations.filter((migration) => !appliedHashes.has(migration.hash));
}

/** Drizzle's two result shapes: postgres-js returns the RowList itself. */
function rowsOf(result: unknown): Record<string, unknown>[] {
  if (Array.isArray(result)) return result as Record<string, unknown>[];
  const withRows = result as { rows?: Record<string, unknown>[] };
  return withRows.rows ?? [];
}

async function readAppliedHashes(db: MigrationDb): Promise<string[]> {
  const result = await db.execute(sql`select hash from drizzle.__drizzle_migrations`);
  return rowsOf(result).map((row) => String(row.hash));
}

/**
 * Brings the database to the journal's state. Returns the hashes it applied
 * this run, in journal order — an empty array means the database already
 * matched the folder.
 */
export async function applyMigrations(
  db: MigrationDb,
  migrations: readonly MigrationMeta[],
): Promise<string[]> {
  await db.execute(sql`create schema if not exists drizzle`);
  await db.execute(sql`create table if not exists drizzle.__drizzle_migrations (
    id serial primary key,
    hash text not null,
    created_at bigint
  )`);

  const pending = pendingMigrations(migrations, new Set(await readAppliedHashes(db)));
  if (pending.length === 0) return [];

  return db.transaction(async (tx) => {
    // Serializes concurrent deploys' migrators; the re-read below then
    // sees whatever a racer committed first.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('pigeon-drizzle-migrations'))`);
    const trulyPending = pendingMigrations(pending, new Set(await readAppliedHashes(tx)));
    for (const migration of trulyPending) {
      for (const statement of migration.sql) {
        await tx.execute(sql.raw(statement));
      }
      await tx.execute(
        sql`insert into drizzle.__drizzle_migrations ("hash", "created_at") values(${migration.hash}, ${migration.folderMillis})`,
      );
    }
    return trulyPending.map((migration) => migration.hash);
  });
}
