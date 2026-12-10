import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';

import { buildOrganization, buildPigeonhole } from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import { organization, pigeonhole } from '@/db/schema';

/**
 * The reserved-hole autonomy backfill (0029, the Dec 10 production finding
 * on #247): workspaces that signed up before the server guard stored Draft
 * only on the reserved built-ins — Needs a human and Shooed — and every
 * gate that read the stored level let them render and draft as ordinary
 * holes. The migration converges the stored state on the holes' identity:
 * Needs a human carries Never Ami, Shooed carries No reply (W-48, A-11).
 */

/** The migration's statements, comments stripped, ready to execute in order. */
function migrationStatements(): string[] {
  // Split on the breakpoint first (drizzle's own order): the breakpoint
  // line starts with '--', so a comment strip before the split would
  // delete it and join the two UPDATEs into one statement.
  return readFileSync('drizzle/0029_backfill_reserved_hole_autonomy.sql', 'utf8')
    .split('--> statement-breakpoint')
    .map((statement) =>
      statement
        .split('\n')
        .filter((line) => !line.trimStart().startsWith('--'))
        .join('\n')
        .trim(),
    )
    .filter((statement) => statement.length > 0);
}

/** Applies the migration the way the deploy migrator does: statement by statement. */
async function runMigration(db: Awaited<ReturnType<typeof testDb>>['db']): Promise<void> {
  for (const statement of migrationStatements()) {
    await db.execute(statement as never);
  }
}

describe('migration 0029: backfill reserved-hole autonomy', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];

  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
  });

  afterAll(async () => {
    await client.close();
  });

  beforeEach(async () => {
    await truncateAll(db);
  });

  async function insertLegacyWorkspace() {
    const [org] = await db.insert(organization).values(buildOrganization()).returning();
    const organizationId = org!.id;
    const holes = await db
      .insert(pigeonhole)
      .values([
        // The legacy rows: reserved slugs still carrying a pre-guard level.
        buildPigeonhole({
          organizationId,
          name: 'Needs a human',
          nameKey: 'needs-a-human',
          autonomy: 'draft_only',
          sortOrder: 0,
        }),
        buildPigeonhole({
          organizationId,
          name: 'Shooed',
          nameKey: 'shooed',
          autonomy: 'draft_only',
          sortOrder: 1,
        }),
        // An ordinary hole at its own level: the backfill must not touch it.
        buildPigeonhole({
          organizationId,
          name: 'Billing',
          nameKey: 'billing',
          autonomy: 'ask_first',
          sortOrder: 2,
        }),
      ])
      .returning();
    return { organizationId, holes };
  }

  it('sets the legacy reserved rows to their reserved behaviors', async () => {
    const { organizationId } = await insertLegacyWorkspace();

    await runMigration(db);

    const rows = await db
      .select()
      .from(pigeonhole)
      .where(eq(pigeonhole.organizationId, organizationId));
    const byKey = new Map(rows.map((row) => [row.nameKey, row.autonomy]));
    expect(byKey.get('needs-a-human')).toBe('never');
    expect(byKey.get('shooed')).toBe('no_reply');
    // The ordinary hole keeps its own level.
    expect(byKey.get('billing')).toBe('ask_first');
  });

  it('leaves reserved rows already carrying their reserved behavior alone', async () => {
    const { organizationId } = await insertLegacyWorkspace();
    // A workspace that already converged (the post-guard seed shape).
    await db
      .update(pigeonhole)
      .set({ autonomy: 'no_reply' })
      .where(eq(pigeonhole.nameKey, 'shooed'));

    await runMigration(db);

    const rows = await db
      .select()
      .from(pigeonhole)
      .where(eq(pigeonhole.organizationId, organizationId));
    const byKey = new Map(rows.map((row) => [row.nameKey, row.autonomy]));
    expect(byKey.get('shooed')).toBe('no_reply');
    expect(byKey.get('needs-a-human')).toBe('never');
  });

  it('is idempotent: a second run changes nothing', async () => {
    const { organizationId } = await insertLegacyWorkspace();

    await runMigration(db);
    await runMigration(db);

    const rows = await db
      .select()
      .from(pigeonhole)
      .where(eq(pigeonhole.organizationId, organizationId));
    const byKey = new Map(rows.map((row) => [row.nameKey, row.autonomy]));
    expect(byKey.get('needs-a-human')).toBe('never');
    expect(byKey.get('shooed')).toBe('no_reply');
  });

  it('covers rows in every workspace, not just the first', async () => {
    const [orgA] = await db.insert(organization).values(buildOrganization()).returning();
    const [orgB] = await db
      .insert(organization)
      .values(buildOrganization({ name: 'Second Workspace' }))
      .returning();
    for (const org of [orgA, orgB]) {
      await db.insert(pigeonhole).values([
        buildPigeonhole({
          organizationId: org!.id,
          name: 'Needs a human',
          nameKey: 'needs-a-human',
          autonomy: 'draft_only',
          sortOrder: 0,
        }),
        buildPigeonhole({
          organizationId: org!.id,
          name: 'Shooed',
          nameKey: 'shooed',
          autonomy: 'draft_only',
          sortOrder: 1,
        }),
      ]);
    }

    await runMigration(db);

    const rows = await db.select().from(pigeonhole);
    const byOrgAndKey = new Map(
      rows.map((row) => [`${row.organizationId}/${row.nameKey}`, row.autonomy]),
    );
    expect(byOrgAndKey.get(`${orgA!.id}/needs-a-human`)).toBe('never');
    expect(byOrgAndKey.get(`${orgA!.id}/shooed`)).toBe('no_reply');
    expect(byOrgAndKey.get(`${orgB!.id}/needs-a-human`)).toBe('never');
    expect(byOrgAndKey.get(`${orgB!.id}/shooed`)).toBe('no_reply');
  });
});
