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
 * Repair migration 0027 vs the re-stranding after the 0026 re-arm.
 *
 * The 0026 re-arm reached production early: PR #214's preview build ran
 * db:migrate against the production database (the same
 * preview-applies-to-prod mechanism that produced the 0022 ghost) while
 * the OLD code was still deployed. The old code's next eligible sweep
 * re-claimed, imported its next 10 window messages, and was hard-killed
 * mid-loop again — the marker stood at a real timestamp once more. The
 * safe code (PR #214) then deployed, but its build skipped 0026 (the
 * timestamp was already journaled) and its gate reads a real timestamp
 * as a terminal completion stamp: the remaining window is frozen.
 *
 * 0027 is the same forward-only repair as 0026, one migration later:
 * clear the marker for exactly the workspaces the rerun owns (a gmail
 * connector whose organization saved a backfillable past-mail choice and
 * finished setup). Under the now-live interruption-safe code,
 * re-running a completed window is a dedup no-op and a stranded one
 * resumes across cycles; an early re-arm by another preview build is
 * harmless because the bounded pass stamps only after a full pass.
 *
 * The harness reproduces the incident state faithfully: schema built
 * through 0026 (from a temp copy of drizzle/ with the journal
 * truncated), then stranded and control connector rows seeded — the
 * state production's deploy carries. 0027 changes no schema, so the
 * tables the rows need already exist at 0026.
 */

// 0027's journal entry (drizzle/meta/_journal.json): the fresh timestamp
// the repair rides in on — later than 0026's, so a deploy applies it.
const REPAIR_0027_WHEN = 1796900000000n;
// The re-stranded claim: the old code's claim-write at 00:35:47.437 UTC
// before its second hard kill — the state read in production.
const RESTRANDED_CLAIM_AT = new Date('2026-12-10T00:35:47.437Z');

/** A drizzle folder copy whose journal stops before an index (prod-before-0027). */
function truncatedDrizzleFolder(maxIdx: number): string {
  const dir = mkdtempSync(join(tmpdir(), 'drizzle-rearm-0027-'));
  cpSync('drizzle', dir, { recursive: true });
  const journalPath = join(dir, 'meta', '_journal.json');
  const journal = JSON.parse(readFileSync(journalPath, 'utf8'));
  journal.entries = journal.entries.filter((entry: { idx: number }) => entry.idx <= maxIdx);
  writeFileSync(journalPath, JSON.stringify(journal, null, 2));
  return dir;
}

describe('migration 0027: re-arm backfill claims re-stranded after the 0026 re-arm', () => {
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
    const id = `cnx-rearm0027-${randomSuffix()}`;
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
    // Production state before the deploy: schema through 0026 (its own
    // re-arm already consumed by the old code's re-claim).
    truncatedFolder = truncatedDrizzleFolder(26);
    await migrate(db, { migrationsFolder: truncatedFolder });
    // The incident row: the interrupted sweep left the claim time standing
    // a second time — the state the frozen production window is in.
    strandedId = await seedConnector(
      'last_7_days',
      new Date('2026-12-01T00:00:00.000Z'),
      'gmail',
      RESTRANDED_CLAIM_AT,
    );
    // Controls the repair must NOT touch.
    fromNowOnId = await seedConnector(
      'from_now_on',
      new Date('2026-12-01T00:00:00.000Z'),
      'gmail',
      new Date('2026-12-10T00:00:00.000Z'),
    );
    setupOpenId = await seedConnector(
      'last_30_days',
      null, // setup still open — the save path owns the backfill
      'gmail',
      new Date('2026-12-10T00:00:00.000Z'),
    );
    nonGmailId = await seedConnector(
      'last_7_days',
      new Date('2026-12-01T00:00:00.000Z'),
      'slack', // not the gmail connector — the rerun never looks at it
      RESTRANDED_CLAIM_AT,
    );
  });

  afterAll(async () => {
    await client.close();
    rmSync(truncatedFolder, { recursive: true, force: true });
  });

  it('applies 0027, not skipped by the stock migrator, and re-arms the re-stranded claim', async () => {
    // The hazard, live: the claim time stands where a completion stamp
    // should be — what the deployed gate reads as "already ran".
    expect(await markerFor(strandedId)).toEqual(RESTRANDED_CLAIM_AT);

    await migrate(db, { migrationsFolder: 'drizzle' });

    const journal = await db.execute<{ created_at: string }>(
      `SELECT created_at FROM drizzle.__drizzle_migrations ORDER BY created_at`,
    );
    const createdAts = journal.rows.map((row) => BigInt(row.created_at));
    expect(createdAts).toContain(REPAIR_0027_WHEN);
    // 0027's own row must stand; later migrations may follow in the
    // ledger — "applied", not "newest", is the invariant (0026's test
    // says the same: an entry needs its own row, not the last one).

    // The re-stranded marker is cleared: the next sweep's rerun re-claims
    // and finishes the window under the deployed bounded logic.
    expect(await markerFor(strandedId)).toBeNull();
  });

  it('leaves markers the rerun does not own untouched', async () => {
    // from_now_on: not a backfillable choice — nothing to re-run.
    expect(await markerFor(fromNowOnId)).not.toBeNull();
    // Setup still open: the save path owns the backfill, not the rerun.
    expect(await markerFor(setupOpenId)).not.toBeNull();
    // Another connector kind: the rerun only looks at gmail connectors.
    expect(await markerFor(nonGmailId)).toEqual(RESTRANDED_CLAIM_AT);
  });
});
