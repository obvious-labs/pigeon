import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';

import { buildOrganization, buildPigeonhole } from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import { organization, pigeonhole } from '@/db/schema';

/**
 * The name-key healing migration (0019): `ensureWorkspaceForUser` once
 * wrote the built-ins' nameKeys raw ('needs_a_human') while every reader —
 * the widget handoff's 'needs-a-human' (C-8), Ami settings' 'how-to' —
 * addresses them by the hyphenated form (T7, 2026-12-09). The migration
 * renames the four underscore built-ins per workspace, skipping one whose
 * hyphenated row already exists (the unique index would reject it).
 */

function migrationSql(): string {
  return readFileSync('drizzle/0019_heal_builtin_pigeonhole_name_keys.sql', 'utf8')
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n');
}

const UNDERSCORE_KEYS = ['how_to', 'feature_request', 'needs_a_human', 'kind_words'] as const;

async function insertLegacyHoles(
  db: Awaited<ReturnType<typeof testDb>>['db'],
  organizationId: string,
) {
  await db
    .insert(pigeonhole)
    .values(
      UNDERSCORE_KEYS.map((nameKey, index) =>
        buildPigeonhole({ organizationId, nameKey, sortOrder: index }),
      ),
    );
}

describe('migration 0019: heal built-in pigeonhole name keys', () => {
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

  it('renames the underscore built-ins to their hyphenated keys', async () => {
    const orgRow = (
      await db
        .insert(organization)
        .values(buildOrganization({ name: 'Legacy' }))
        .returning()
    )[0]!;
    await insertLegacyHoles(db, orgRow.id);

    await db.execute(migrationSql());

    const rows = await db.select().from(pigeonhole).where(eq(pigeonhole.organizationId, orgRow.id));
    const keys = rows.map((row) => row.nameKey).sort();
    expect(keys).toEqual(['feature-request', 'how-to', 'kind-words', 'needs-a-human']);
  });

  it('leaves non-built-in spellings and already-hyphenated rows alone, and skips a colliding rename', async () => {
    const orgRow = (
      await db
        .insert(organization)
        .values(buildOrganization({ name: 'Mixed' }))
        .returning()
    )[0]!;

    // A workspace that already carries the hyphenated row (say, a member
    // re-created the hole after deleting it): the rename must skip rather
    // than violate `pigeonhole_org_name_key_unique`.
    await db
      .insert(pigeonhole)
      .values([
        buildPigeonhole({ organizationId: orgRow.id, nameKey: 'needs-a-human', sortOrder: 0 }),
        ...UNDERSCORE_KEYS.map((nameKey, index) =>
          buildPigeonhole({ organizationId: orgRow.id, nameKey, sortOrder: index + 1 }),
        ),
      ]);

    await db.execute(migrationSql());

    const rows = await db.select().from(pigeonhole).where(eq(pigeonhole.organizationId, orgRow.id));
    const keys = rows.map((row) => row.nameKey).sort();
    // 'needs_a_human' skipped (its hyphen twin exists); the rest healed.
    expect(keys).toEqual([
      'feature-request',
      'how-to',
      'kind-words',
      'needs-a-human',
      'needs_a_human',
    ]);
  });

  it('is idempotent: a healed database matches no row on a second run', async () => {
    const orgRow = (
      await db
        .insert(organization)
        .values(buildOrganization({ name: 'Twice' }))
        .returning()
    )[0]!;
    await insertLegacyHoles(db, orgRow.id);

    await db.execute(migrationSql());
    await db.execute(migrationSql());

    const rows = await db.select().from(pigeonhole).where(eq(pigeonhole.organizationId, orgRow.id));
    const keys = rows.map((row) => row.nameKey).sort();
    expect(keys).toEqual(['feature-request', 'how-to', 'kind-words', 'needs-a-human']);
  });
});
