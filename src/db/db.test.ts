import { afterAll, describe, expect, it } from 'vitest';
import { testDb } from '@/testing/testDb';
import { schemaProbe } from '@/db/schema/schema';

describe('schema probe on PGlite', () => {
  let client: Awaited<ReturnType<typeof testDb>>['client'] | undefined;
  afterAll(async () => {
    await client?.close();
  });

  it('applies migrations and round-trips a row', async () => {
    const opened = await testDb();
    client = opened.client;
    await opened.db.insert(schemaProbe).values({ note: 'bootstrap' });
    const rows = await opened.db.select().from(schemaProbe);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.note).toBe('bootstrap');
  });
});
