import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { connector } from '@/db/schema';

/**
 * Repair migration 0026 vs the 2026-12-09 backfill-rerun incident.
 *
 * The deployed rerun (PR #188) wrote the CLAIM time into
 * `connector.gmail_backfill_ran_at` before listing the window, and its
 * serverless function was hard-killed mid-loop — bypassing the catch that
 * releases the claim. The marker then stood at a real timestamp, every
 * later cycle read it as "the backfill ran", and the unimported rest of
 * the window was never retried (org d91ceb17: 9 of 39 messages stored,
 * the 30 oldest silently lost).
 *
 * The code fix (interruption-safe rerun: bounded sequential passes, the
 * claim as an in-flight sentinel, release-until-complete, stamp only
 * after a full pass) cannot unstick the stranded rows the old code left
 * behind — its skip condition treats a real timestamp as terminal by
 * design. Migration 0026 is the forward-only repair: it clears the
 * marker for exactly the workspaces the rerun owns (a gmail connector
 * whose organization saved a backfillable past-mail choice and finished
 * setup), so the next sweep re-runs each window under the new bounded
 * logic; the intake-identity dedup makes already-stored messages no-ops.
 *
 * The harness reproduces the incident state faithfully: schema built
 * through 0022 (from a temp copy of drizzle/ with the journal
 * truncated), then stranded and control connector rows seeded — the
 * state production's deploy will carry. 0026 changes no schema, so the
 * tables the rows need already exist at 0022.
 */

// 0025's journal entry (drizzle/meta/_journal.json): the fresh timestamp
// the repair rides in on — later than 0022's, so a deploy applies it.
const REPAIR_0026_WHEN = 1796866000000n;
// The incident's stranded claim: the exact marker value read in production.
const STRANDED_CLAIM_AT = new Date('2026-12-09T23:25:02.344Z');

/** A drizzle folder copy whose journal stops before an index (prod-before-0026). */
function truncatedDrizzleFolder(maxIdx: number): string {
  const dir = mkdtempSync(join(tmpdir(), 'drizzle-rearm-'));
  cpSync('drizzle', dir, { recursive: true });
  const journalPath = join(dir, 'meta', '_journal.json');
  const journal = JSON.parse(readFileSync(journalPath, 'utf8'));
  journal.entries = journal.entries.filter((entry: { idx: number }) => entry.idx <= maxIdx);
  writeFileSync(journalPath, JSON.stringify(journal, null, 2));
  return dir;
}

describe('migration 0026: re-arm backfill claims stranded by the interrupted rerun', () => {
  let db: PgliteDatabase;
  let client: PGlite;
  let truncatedFolder: string;
  // Connector ids seeded before the migration runs.
  let strandedId: string; // backfillable choice, finished setup — the incident
  let fromNowOnId: string; // not a backfillable choice
  let setupOpenId: string; // backfillable choice, setup still open
  let nonGmailId: string; // another connector kind in the affected org shape

  async function seedConnector(
    choice: string | null,
    setupFinishedAt: Date | null,
    kind: typeof connector.$inferInsert.kind,
    marker: Date | null,
  ): Promise<string> {
    // Raw SQL, not a drizzle insert: the current schema names every
    // organization column, including ones the legacy database does not
    // have yet, and a drizzle insert cannot omit them. The migration
    // under test does not read the newer columns, so the seed names only
    // the columns the legacy schema actually carries.
    const organizationId = randomUUID();
    await db.execute(sql`
      insert into "organization" ("id", "name", "slug", "setup_past_mail_choices", "setup_finished_at")
      values (${organizationId}, 'Bird Seed', ${`bird-seed-${randomUUID().slice(0, 8)}`}, ${choice}, ${setupFinishedAt})
    `);
    const id = `cnx-rearm-${randomSuffix()}`;
    await db.insert(connector).values({
      id,
      organizationId,
      kind,
      state: 'connected',
      externalAccount: 'events@example.test',
      accessToken: 'stored-token',
      gmailBackfillRanAt: marker,
    });
    return id;
  }

  function randomSuffix(): string {
    return Math.random().toString(36).slice(2, 10);
  }

  async function markerFor(connectorId: string): Promise<Date | null> {
    const rows = await db.select().from(connector).where(eq(connector.id, connectorId));
    return rows[0]!.gmailBackfillRanAt;
  }

  beforeAll(async () => {
    client = new PGlite();
    db = drizzle(client);
    // Production state before the deploy: schema through 0022.
    truncatedFolder = truncatedDrizzleFolder(22);
    await migrate(db, { migrationsFolder: truncatedFolder });
    // The incident row: the interrupted rerun left the claim time standing.
    strandedId = await seedConnector(
      'last_7_days',
      new Date('2026-12-01T00:00:00.000Z'),
      'gmail',
      STRANDED_CLAIM_AT,
    );
    // Controls the repair must NOT touch.
    fromNowOnId = await seedConnector(
      'from_now_on',
      new Date('2026-12-01T00:00:00.000Z'),
      'gmail',
      new Date('2026-12-09T00:00:00.000Z'),
    );
    setupOpenId = await seedConnector(
      'last_30_days',
      null, // setup still open — the save path owns the backfill
      'gmail',
      new Date('2026-12-09T00:00:00.000Z'),
    );
    nonGmailId = await seedConnector(
      'last_7_days',
      new Date('2026-12-01T00:00:00.000Z'),
      'slack', // not the gmail connector — the rerun never looks at it
      STRANDED_CLAIM_AT,
    );
  });

  afterAll(async () => {
    await client.close();
    rmSync(truncatedFolder, { recursive: true, force: true });
  });

  it('applies 0026 with a fresh journal entry and re-arms the stranded claim', async () => {
    // The hazard, live: the claim time stands where a completion stamp
    // should be — the state every later cycle read as "already ran".
    expect(await markerFor(strandedId)).toEqual(STRANDED_CLAIM_AT);

    await migrate(db, { migrationsFolder: 'drizzle' });

    const journal = await db.execute<{ created_at: string }>(
      `SELECT created_at FROM drizzle.__drizzle_migrations ORDER BY created_at`,
    );
    const createdAts = journal.rows.map((row) => BigInt(row.created_at));
    expect(createdAts).toContain(REPAIR_0026_WHEN);
    // 0027 (the second re-arm) may follow in the journal — 0026 only
    // needs its own row applied, not to be the newest entry forever.

    // The stranded marker is cleared: the next sweep's rerun re-claims
    // and finishes the window under the new bounded logic.
    expect(await markerFor(strandedId)).toBeNull();
  });

  it('leaves markers the rerun does not own untouched', async () => {
    // from_now_on: not a backfillable choice — nothing to re-run.
    expect(await markerFor(fromNowOnId)).not.toBeNull();
    // Setup still open: the save path owns the backfill, not the rerun.
    expect(await markerFor(setupOpenId)).not.toBeNull();
    // Another connector kind: the rerun only looks at gmail connectors.
    expect(await markerFor(nonGmailId)).toEqual(STRANDED_CLAIM_AT);
  });
});
