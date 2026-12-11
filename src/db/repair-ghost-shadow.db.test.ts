import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

/**
 * Repair migration 0022 vs the production journal's preview-applied last row.
 *
 * drizzle's migrate loop (pg-core/dialect.js) applies a migration only when
 * the LAST applied row's created_at is older than the migration's journal
 * timestamp (`Number(lastDbMigration.created_at) < migration.folderMillis`)
 * — a timestamp comparison, not hash-based. A preview build sharing the
 * production DATABASE_URL ran db:migrate with migration 0021
 * (0021_furry_ben_urich, the webhook_event migration) before 0020 had ever
 * landed, leaving journal row id 34 (created_at 1796856436676). That row's
 * timestamp shadows main's 0020_awesome_ricochet (folderMillis
 * 1796856332727): every deploy reports "migrations applied" while applying
 * nothing, and `connector.gmail_backfill_ran_at` never exists (42703 in the
 * Gmail sync cron).
 *
 * The fix is repair migration 0022 with a journal timestamp LATER than the
 * last applied row, so the migrator applies it in exactly this state. Red
 * against the old tree is impossible for DDL drift (the old tree simply has
 * no 0022 to apply); the green-with-ghost-row proof below is the one that
 * matters.
 *
 * The harness reproduces the production state faithfully: schema built
 * through 0019 (from a temp copy of drizzle/ with the journal truncated),
 * then the preview's row seeded as the journal's newest entry — the shape
 * the migrator actually sees (`order by created_at desc limit 1`).
 */

// The production journal's last row: applied by a preview build, its
// hash is the raw-file sha256 of the migration the preview carried. Upstream
// main now ships that same file as 0021_furry_ben_urich — the hash below is
// computed from it, not fabricated. The row's id is seeded far above the
// ids this journal can ever hand out (the migrator's own inserts take the
// sequence's next value, and the journal grows one entry per migration),
// so the exact production number does not matter and the test keeps
// working as new migrations land. Production saw the same shape: a row
// newer than every schema migration this tree knew.
const PREVIEW_ROW_HASH_PREFIX = '5fecb085';
const PREVIEW_ROW_CREATED_AT = 1796856436676n;
const PREVIEW_ROW_ID = 999999;

// 0021_furry's journal timestamp on main equals the preview row's
// created_at, so the migrator skips it too (no duplicate journal row).
const MIGRATION_0021_FURRY_WHEN = 1796856436676n;
// 0020's folderMillis — EARLIER than the last applied row, hence shadowed.
const MIGRATION_0020_WHEN = 1796856332727n;

// 0022's journal entry (drizzle/meta/_journal.json): the fresh timestamp the
// repair rides in on.
const REPAIR_0022_TAG = '0022_repair_ghost_shadows_ricochet';
const REPAIR_0022_WHEN = 1796858222365n;

function sha256(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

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

/** The id the preview row took, captured when it is seeded. */
let previewRowId = 0;

async function seedPreviewJournalRow(client: PGlite) {
  await client.query(
    `INSERT INTO drizzle.__drizzle_migrations (id, hash, created_at)
     VALUES (${PREVIEW_ROW_ID}, '${sha256('drizzle/0021_furry_ben_urich.sql')}', ${PREVIEW_ROW_CREATED_AT})`,
  );
  previewRowId = PREVIEW_ROW_ID;
}

describe('migration 0022: repair the shadowed 0020 (gmail_backfill_ran_at)', () => {
  let db: PgliteDatabase;
  let client: PGlite;
  let truncatedFolder: string;

  beforeAll(async () => {
    client = new PGlite();
    db = drizzle(client);
    // Production state: schema through 0019, then the preview's row claiming
    // the journal's "last applied" slot with a later timestamp.
    truncatedFolder = truncatedDrizzleFolder(19);
    await migrate(db, { migrationsFolder: truncatedFolder });
    await seedPreviewJournalRow(client);
  });

  afterAll(async () => {
    await client.close();
    rmSync(truncatedFolder, { recursive: true, force: true });
  });

  it('the preview row hash starts with the journal prefix seen in production', () => {
    expect(sha256('drizzle/0021_furry_ben_urich.sql').startsWith(PREVIEW_ROW_HASH_PREFIX)).toBe(
      true,
    );
  });

  it('applies 0022 despite the later-timestamped preview row and creates the column', async () => {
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

    // 0022 applied after the preview row...
    expect(createdAts).toContain(REPAIR_0022_WHEN);
    // ...while shadowed 0020 stayed skipped, exactly as in production.
    expect(createdAts).not.toContain(MIGRATION_0020_WHEN);
    // 0021_furry was not re-applied on top of the preview's row.
    expect(createdAts.filter((when) => when === MIGRATION_0021_FURRY_WHEN)).toHaveLength(1);
    // The repair got through despite the preview row's later-timestamped
    // shadowing: its own when is newer than the preview's, so the migrator's
    // ordering let it through. (Later migrations, e.g. the connector_vote
    // 0023, may apply after it — the repair being last is not the property
    // under test.)
    expect(REPAIR_0022_WHEN).toBeGreaterThan(PREVIEW_ROW_CREATED_AT);

    const repairRow = journal.rows.find((row) => BigInt(row.created_at) === REPAIR_0022_WHEN)!;
    // migrator.js hashes the RAW file content (no trim before hashing).
    expect(repairRow.hash).toBe(sha256(`drizzle/${REPAIR_0022_TAG}.sql`));

    // The column the deployed sync code selects now exists.
    const after = await db.execute<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
       WHERE table_name = 'connector' AND column_name = 'gmail_backfill_ran_at'`,
    );
    expect(after.rows).toHaveLength(1);
  });

  it('leaves the preview row in place and untouched', async () => {
    const ghost = await db.execute<{ id: number }>(
      `SELECT id FROM drizzle.__drizzle_migrations WHERE id = ${previewRowId}
       AND hash LIKE '${PREVIEW_ROW_HASH_PREFIX}%'
       AND created_at = ${PREVIEW_ROW_CREATED_AT}`,
    );
    expect(ghost.rows).toEqual([{ id: previewRowId }]);
  });
});
