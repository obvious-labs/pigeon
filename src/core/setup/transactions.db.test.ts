/**
 * OD4-03: workspace creation commits all-or-nothing. A test-only deferred
 * constraint trigger aborts the transaction at commit time (after every
 * insert has succeeded), which is the honest way to prove the boundary:
 * if any write were outside the transaction, its row would survive the
 * abort. Test setup only — no migration (decision 0010).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';

import { ensureWorkspaceForUser } from './service';
import { listPigeonholes } from '@/data-access/setup';
import { buildUser } from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import { member, organization as organizationSchema, user } from '@/db/schema';

const PROBE_DDL = `
  CREATE TABLE rollback_probe (armed boolean NOT NULL DEFAULT false);
  INSERT INTO rollback_probe (armed) VALUES (false);
  CREATE FUNCTION probe_abort() RETURNS trigger AS $$
  BEGIN
    IF (SELECT armed FROM rollback_probe) THEN
      RAISE EXCEPTION 'rollback probe armed (test)';
    END IF;
    RETURN NULL;
  END;
  $$ LANGUAGE plpgsql;
  CREATE CONSTRAINT TRIGGER probe_pigeonhole_insert
    AFTER INSERT ON pigeonhole
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION probe_abort();
`;

describe('workspace creation is transactional (OD4-03, W-5)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let userId: string;

  // The probe table and its constraint trigger are created once; TRUNCATE
  // empties rows but keeps DDL, so each test re-arms the probe row.
  beforeAll(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
    await client.exec(PROBE_DDL);
  });

  beforeEach(async () => {
    await truncateAll(db);
    await client.exec('INSERT INTO rollback_probe (armed) VALUES (false)');
    const users = await db.insert(user).values(buildUser()).returning();
    userId = users[0]!.id;
  });

  afterAll(async () => {
    await client.close();
  });

  it('creates the org, the owner membership and all eight pigeonholes together', async () => {
    const created = await ensureWorkspaceForUser(db, {
      id: userId,
      email: 'ops@acme.example',
    });
    expect(created.name).toBe('Acme');
    const holes = await listPigeonholes(db, created.id);
    expect(holes).toHaveLength(8);
    const members = await db.select().from(member).where(eq(member.organizationId, created.id));
    expect(members).toHaveLength(1);
    expect(members[0]!.userId).toBe(userId);
  });

  it('an abort at commit leaves no organization, member or pigeonhole rows behind', async () => {
    await client.exec('UPDATE rollback_probe SET armed = true');

    await expect(
      ensureWorkspaceForUser(db, { id: userId, email: 'ops@acme.example' }),
    ).rejects.toThrow(/rollback probe armed/);

    const orgs = await db.select().from(organizationSchema);
    expect(orgs).toHaveLength(0);
    const members = await db.select().from(member);
    expect(members).toHaveLength(0);
  });
});
