import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { getConnector, upsertConnector } from './setup';
import { buildOrganization } from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import { organization } from '@/db/schema';

/**
 * The connector upsert over PGlite, for the one write the Gmail consent
 * makes. The re-consent case is the one that matters (2026-12-09): Google
 * reissues the refresh token only on the first consent (or with
 * prompt=consent), so a re-consent answer may carry none — and storing
 * that absence must not erase the long-lived credential already held.
 */
describe('upsertConnector over PGlite', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let organizationId: string;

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
    const [org] = await db.insert(organization).values(buildOrganization()).returning();
    organizationId = org!.id;
  });

  it('stores the consent credentials on a first connect', async () => {
    await upsertConnector(db, {
      organizationId,
      kind: 'gmail',
      state: 'connected',
      scopes: 'read,send',
      accessToken: 'at-1',
      refreshToken: 'rt-1',
      accessTokenExpiresAt: new Date('2026-12-09T13:00:00Z'),
    });
    const stored = await getConnector(db, { organizationId, kind: 'gmail' });
    expect(stored?.accessToken).toBe('at-1');
    expect(stored?.refreshToken).toBe('rt-1');
    expect(stored?.accessTokenExpiresAt).toEqual(new Date('2026-12-09T13:00:00Z'));
  });

  it('replaces the tokens when a re-consent reissues the refresh token', async () => {
    await upsertConnector(db, {
      organizationId,
      kind: 'gmail',
      state: 'connected',
      accessToken: 'at-1',
      refreshToken: 'rt-1',
    });
    await upsertConnector(db, {
      organizationId,
      kind: 'gmail',
      state: 'connected',
      accessToken: 'at-2',
      refreshToken: 'rt-2',
      accessTokenExpiresAt: new Date('2026-12-09T14:00:00Z'),
    });
    const stored = await getConnector(db, { organizationId, kind: 'gmail' });
    expect(stored?.accessToken).toBe('at-2');
    expect(stored?.refreshToken).toBe('rt-2');
    expect(stored?.accessTokenExpiresAt).toEqual(new Date('2026-12-09T14:00:00Z'));
  });

  it('keeps the stored refresh token when a re-consent reissues none', async () => {
    await upsertConnector(db, {
      organizationId,
      kind: 'gmail',
      state: 'connected',
      accessToken: 'at-1',
      refreshToken: 'rt-1',
      accessTokenExpiresAt: new Date('2026-12-09T13:00:00Z'),
    });
    // The prompt=consent flow reissues one, but the absent case must not
    // erase the only long-lived credential the workspace has.
    await upsertConnector(db, {
      organizationId,
      kind: 'gmail',
      state: 'connected',
      accessToken: 'at-2',
      accessTokenExpiresAt: new Date('2026-12-09T14:00:00Z'),
    });
    const stored = await getConnector(db, { organizationId, kind: 'gmail' });
    expect(stored?.accessToken).toBe('at-2');
    expect(stored?.refreshToken).toBe('rt-1');
  });
});
