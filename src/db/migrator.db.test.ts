/**
 * Pins the deploy migrator against the Dec 9 production outage: a branch
 * deploy of a not-yet-merged PR applied its migration 0021 to the shared
 * production database, recording a ledger row newer than main's pending
 * 0020 — and drizzle's timestamp-based migrator skipped 0020 on every
 * deploy after that, so every signed-in page died on the missing
 * `connector.gmail_backfill_ran_at` column. These tests run on a raw
 * PGlite (not the migrated testDb fixture) so the ledger starts empty and
 * the scenario is built by hand.
 */
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { PGlite } from '@electric-sql/pglite';
import type { MigrationMeta } from 'drizzle-orm/migrator';
import { describe, expect, it } from 'vitest';

import { applyMigrations, pendingMigrations } from './migrator';

/** The created_at the branch deploy's migration 0021 recorded in production. */
const BRANCH_LEDGER_MILLIS = 1796856436676;

/** Two main-line migrations whose journal timestamps predate that row. */
const MAIN_MIGRATIONS: MigrationMeta[] = [
  {
    hash: 'main-0020-hash',
    sql: ['create table demo_connector (id text)'],
    folderMillis: 1796856332727,
    bps: false,
  },
  {
    hash: 'main-0021-hash',
    sql: ['create table demo_event (id text)'],
    folderMillis: 1796856389000,
    bps: false,
  },
];

function rawDb() {
  return drizzle(new PGlite());
}

async function ledgerRows(db: ReturnType<typeof rawDb>) {
  const result = await db.execute(
    sql`select hash, created_at from drizzle.__drizzle_migrations order by id`,
  );
  const rows = Array.isArray(result)
    ? (result as Record<string, unknown>[])
    : ((result as { rows?: Record<string, unknown>[] }).rows ?? []);
  return rows.map((row) => ({ hash: String(row.hash), createdAt: String(row.created_at) }));
}

describe('pendingMigrations', () => {
  it('selects exactly the migrations whose hash the ledger lacks', () => {
    const pending = pendingMigrations(MAIN_MIGRATIONS, new Set(['main-0020-hash']));
    expect(pending.map((migration) => migration.hash)).toEqual(['main-0021-hash']);
  });
});

describe('applyMigrations', () => {
  it('applies a pending migration whose timestamp predates a branch deploy ledger row', async () => {
    const db = await rawDb();
    // The production state when the signed-in pages died: a branch-only
    // migration recorded with a newer timestamp than main's pending one.
    await applyMigrations(db, []);
    await db.execute(
      sql`insert into drizzle.__drizzle_migrations ("hash", "created_at") values('branch-0021-hash', ${BRANCH_LEDGER_MILLIS})`,
    );

    const applied = await applyMigrations(db, MAIN_MIGRATIONS);

    expect(applied).toEqual(['main-0020-hash', 'main-0021-hash']);
    // drizzle's old timestamp check skipped both (their `when` is older
    // than the branch row), leaving the tables missing — the outage.
    await db.execute(sql`select id from demo_connector`);
    await db.execute(sql`select id from demo_event`);
    // Each of these boots a fresh PGlite and applies real migrations; the
    // 5s default is marginal even on a green main (8.6s file in CI) and
    // times out under shard contention, so give the boots room.
  }, 20_000);

  it('records ledger rows drizzle-kit reads, keeping the branch row intact', async () => {
    const db = await rawDb();
    await applyMigrations(db, []);
    await db.execute(
      sql`insert into drizzle.__drizzle_migrations ("hash", "created_at") values('branch-0021-hash', ${BRANCH_LEDGER_MILLIS})`,
    );

    await applyMigrations(db, MAIN_MIGRATIONS);

    const rows = await ledgerRows(db);
    expect(rows).toHaveLength(3);
    expect(rows.map((row) => row.hash)).toEqual([
      'branch-0021-hash',
      'main-0020-hash',
      'main-0021-hash',
    ]);
    expect(rows[1]?.createdAt).toBe('1796856332727');
  }, 20_000);

  it('applies nothing on the second run', async () => {
    const db = await rawDb();
    await applyMigrations(db, MAIN_MIGRATIONS);

    const second = await applyMigrations(db, MAIN_MIGRATIONS);

    expect(second).toEqual([]);
    expect(await ledgerRows(db)).toHaveLength(2);
  }, 20_000);
});
