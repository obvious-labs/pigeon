import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

/**
 * Repair migration 0021 vs the production ghost journal row.
 *
 * drizzle's migrate loop (pg-core/dialect.js) applies a migration only when
 * the LAST applied row's created_at is older than the migration's journal
 * timestamp (`Number(lastDbMigration.created_at) < migration.folderMillis`)
 * — a timestamp comparison, not hash-based. A preview build sharing the
 * production DATABASE_URL ran db:migrate with its own now-deleted 0020,
 * leaving a ghost journal row (hash matching no file on main, created_at
 * 1796856436676) that permanently shadows main's 0020
 * (folderMillis 1796856332727): every deploy reports "migrations applied"
 * while applying nothing, and `connector.gmail_backfill_ran_at` never
 * exists (42703 in the Gmail sync cron).
 *
 * The fix is repair migration 0021 with a journal timestamp LATER than the
 * ghost row, so the migrator applies it in exactly this state. Red against
 * the old tree is impossible for DDL drift (the old tree simply has no 0021
 * to apply); the green-with-ghost-row proof below is the one that matters.
 *
 * The harness reproduces the production state faithfully: schema built
 * through 0019 (from a temp copy of drizzle/ with the journal truncated),
 * then the ghost row seeded as the journal's newest entry — the shape the
 * migrator actually sees (`order by created_at desc limit 1`).
 */

// The production ghost row: id 34, created 2026-12-09 22:47:16 UTC by a
// preview build of a branch whose 0020 no longer exists on main. Only the
// hash PREFIX was verified against the production journal (5fecb085...);
// the tail is not fabricated here. The migrator never compares hashes —
// timestamps only (pg-core/dialect.js) — so the prefix alone still pins the
// hazard: no migration file on this tree starts with it.
const GHOST_HASH_PREFIX = '5fecb085';
const GHOST_CREATED_AT = 1796856436676n;
const GHOST_ID = 34;

// 0021's journal entry (drizzle/meta/_journal.json): the fresh timestamp the
// repair rides in on.
const REPAIR_0021_TAG = '0021_repair_ghost_shadows_ricochet';
const REPAIR_0021_WHEN = 1796858222365n;
// 0020's folderMillis — EARLIER than the ghost row, hence shadowed in prod.
const MIGRATION_0020_WHEN = 1796856332727n;

/** A drizzle folder copy whose journal stops before an index (prod-before-0020). */
function truncatedDrizzleFolder(maxIdx: number): string {
  const dir = mkdtempSync(join(tmpdir(), 'drizzle-ghost-'));
  cpSync('drizzle', dir, { recursive: true });
  const journalPath = join(dir, 'meta', '_journal.json');
  const journal = JSON.parse(readFileSync(journalPath, 'utf8'));
  journal.entries = journal.entries.filter((entry: { idx: number }) => entry.idx <= maxIdx);
  writeFileSync(journalPath, JSON.stringify(journal, null, 2));
  return dir;
}

async function seedGhostRow(client: PGlite) {
  // A 64-hex placeholder built on the verified prefix: the migrator stores
  // hashes but never reads them back.
  const hash = `${GHOST_HASH_PREFIX}${'0'.repeat(64 - GHOST_HASH_PREFIX.length)}`;
  await client.exec(
    `INSERT INTO drizzle.__drizzle_migrations (id, hash, created_at)
     VALUES (${GHOST_ID}, '${hash}', ${GHOST_CREATED_AT})`,
  );
}

function sha256OfEveryMigrationFile(): Set<string> {
  const hashes = new Set<string>();
  for (const file of readdirSync('drizzle').filter((f) => f.endsWith('.sql'))) {
    hashes.add(
      createHash('sha256')
        .update(readFileSync(`drizzle/${file}`))
        .digest('hex'),
    );
  }
  return hashes;
}

describe('migration 0021: repair the ghost-shadowed 0020 (gmail_backfill_ran_at)', () => {
  let db: PgliteDatabase;
  let client: PGlite;
  let truncatedFolder: string;

  beforeAll(async () => {
    client = new PGlite();
    db = drizzle(client);
    // Production state: schema through 0019, then the ghost row claiming
    // the journal's "last applied" slot with a later timestamp.
    truncatedFolder = truncatedDrizzleFolder(19);
    await migrate(db, { migrationsFolder: truncatedFolder });
    await seedGhostRow(client);
  });

  afterAll(async () => {
    await client.close();
    rmSync(truncatedFolder, { recursive: true, force: true });
  });

  it('the ghost hash prefix matches no migration file on this tree (the prod hazard)', () => {
    const matches = [...sha256OfEveryMigrationFile()].filter((hash) =>
      hash.startsWith(GHOST_HASH_PREFIX),
    );
    expect(matches).toEqual([]);
  });

  it('applies 0021 despite the later-timestamped ghost row and creates the column', async () => {
    // The hazard, live: the marker column the deployed sync code selects
    // does not exist before the repair runs.
    const before = await db.execute<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
       WHERE table_name = 'connector' AND column_name = 'gmail_backfill_ran_at'`,
    );
    expect(before.rows).toHaveLength(0);

    await migrate(db, { migrationsFolder: 'drizzle' });

    const journal = await db.execute<{ id: number; hash: string; created_at: string }>(
      `SELECT id, hash, created_at FROM drizzle.__drizzle_migrations ORDER BY created_at`,
    );
    const createdAts = journal.rows.map((row) => BigInt(row.created_at));

    // 0021 applied after the ghost row...
    expect(createdAts).toContain(REPAIR_0021_WHEN);
    // ...while shadowed 0020 stayed skipped, exactly as in production.
    expect(createdAts).not.toContain(MIGRATION_0020_WHEN);
    expect(createdAts[createdAts.length - 1]).toBe(REPAIR_0021_WHEN);

    const repairRow = journal.rows.find((row) => BigInt(row.created_at) === REPAIR_0021_WHEN)!;
    // migrator.js hashes the RAW file content (no trim before hashing).
    expect(repairRow.hash).toBe(
      createHash('sha256')
        .update(readFileSync(`drizzle/${REPAIR_0021_TAG}.sql`))
        .digest('hex'),
    );

    // The column the deployed sync code selects now exists.
    const after = await db.execute<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
       WHERE table_name = 'connector' AND column_name = 'gmail_backfill_ran_at'`,
    );
    expect(after.rows).toHaveLength(1);
  });

  it('leaves the ghost row in place and untouched', async () => {
    const ghost = await db.execute<{ id: number }>(
      `SELECT id FROM drizzle.__drizzle_migrations WHERE id = ${GHOST_ID}
       AND hash LIKE '${GHOST_HASH_PREFIX}%'
       AND created_at = ${GHOST_CREATED_AT}`,
    );
    expect(ghost.rows).toEqual([{ id: GHOST_ID }]);
  });
});
