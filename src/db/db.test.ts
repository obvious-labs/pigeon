import { afterAll, describe, expect, it } from 'vitest';
import { testDb } from '@/testing/testDb';
import { organization } from '@/db/schema';

describe('migrations on PGlite', () => {
  let client: Awaited<ReturnType<typeof testDb>>['client'] | undefined;
  afterAll(async () => {
    await client?.close();
  });

  it('applies all migrations to an empty database', async () => {
    const opened = await testDb();
    client = opened.client;
    const rows = await opened.db.select().from(organization);
    expect(rows).toHaveLength(0);
  });
});
