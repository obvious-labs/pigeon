import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  getConnectorCredentials,
  upsertConnector,
  upsertConnectedConnector,
} from './connector-credentials';
import { resetConnectorToDisconnected } from './connectors';
import { getConnector, listConnectors } from './setup';
import { getConnectorByKind, getConnectorByWidgetKey } from './inbox';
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
    const stored = await getConnectorCredentials(db, { organizationId, kind: 'gmail' });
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
    const stored = await getConnectorCredentials(db, { organizationId, kind: 'gmail' });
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
    const stored = await getConnectorCredentials(db, { organizationId, kind: 'gmail' });
    expect(stored?.accessToken).toBe('at-2');
    expect(stored?.refreshToken).toBe('rt-1');
  });

  it('resetConnectorToDisconnected clears accessToken, refreshToken, and accessTokenExpiresAt to NULL', async () => {
    await upsertConnector(db, {
      organizationId,
      kind: 'gmail',
      state: 'connected',
      scopes: 'read,send',
      externalAccount: 'support@acme.example',
      accessToken: 'at-disconnect',
      refreshToken: 'rt-disconnect',
      accessTokenExpiresAt: new Date('2026-12-09T13:00:00Z'),
    });

    await resetConnectorToDisconnected(db, organizationId, 'gmail');

    const stored = await getConnectorCredentials(db, { organizationId, kind: 'gmail' });
    expect(stored?.state).toBe('not_connected');
    expect(stored?.accessToken).toBeNull();
    expect(stored?.refreshToken).toBeNull();
    expect(stored?.accessTokenExpiresAt).toBeNull();
  });

  it('upsertConnectedConnector overwrites accessToken, refreshToken, and accessTokenExpiresAt on insert and conflict update', async () => {
    await upsertConnectedConnector(db, organizationId, 'gmail', {
      state: 'connected',
      scopes: 'read,send',
      accessToken: 'at-initial',
      refreshToken: 'rt-initial',
      accessTokenExpiresAt: new Date('2026-12-09T13:00:00Z'),
    });
    const first = await getConnectorCredentials(db, { organizationId, kind: 'gmail' });
    expect(first?.accessToken).toBe('at-initial');
    expect(first?.refreshToken).toBe('rt-initial');
    expect(first?.accessTokenExpiresAt).toEqual(new Date('2026-12-09T13:00:00Z'));

    // Reconnecting without refreshToken/expiry must overwrite stale values to NULL.
    await upsertConnectedConnector(db, organizationId, 'gmail', {
      state: 'connected',
      scopes: 'read,send',
      accessToken: 'at-reconnected',
    });
    const second = await getConnectorCredentials(db, { organizationId, kind: 'gmail' });
    expect(second?.accessToken).toBe('at-reconnected');
    expect(second?.refreshToken).toBeNull();
    expect(second?.accessTokenExpiresAt).toBeNull();
  });

  it('narrowed connector queries exclude accessToken, refreshToken, and accessTokenExpiresAt', async () => {
    await upsertConnectedConnector(db, organizationId, 'gmail', {
      state: 'connected',
      scopes: 'read,send',
      externalAccount: 'support@acme.example',
      accessToken: 'secret-gmail-at',
      refreshToken: 'secret-gmail-rt',
      accessTokenExpiresAt: new Date('2026-12-09T13:00:00Z'),
    });
    await upsertConnectedConnector(db, organizationId, 'chat_widget', {
      state: 'connected',
      widgetKey: 'widget-key-123',
      accessToken: 'should-not-leak',
      refreshToken: 'should-not-leak-rt',
      accessTokenExpiresAt: new Date('2026-12-09T13:00:00Z'),
    });

    const listed = await listConnectors(db, organizationId);
    const single = await getConnector(db, { organizationId, kind: 'gmail' });
    const byKind = await getConnectorByKind(db, organizationId, 'gmail');
    const byWidgetKey = await getConnectorByWidgetKey(db, 'widget-key-123');

    for (const row of [...listed, single, byKind, byWidgetKey]) {
      expect(row).toBeDefined();
      expect('accessToken' in (row as Record<string, unknown>)).toBe(false);
      expect('refreshToken' in (row as Record<string, unknown>)).toBe(false);
      expect('accessTokenExpiresAt' in (row as Record<string, unknown>)).toBe(false);
    }
  });
});
