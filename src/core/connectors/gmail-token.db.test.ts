import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { ensureFreshGmailToken } from './gmail-token';
import { readConnectorCredentials, saveConnectorCredentials } from './credentials';
import { isEncryptedCredential } from './crypto';
import { getConnectorCredentials } from '@/data-access/connector-credentials';
import { buildOrganization } from '@/testing/factories';
import { truncateAll } from '@/db/seed/helpers';
import { testDb } from '@/testing/testDb';
import { organization } from '@/db/schema';
import type { GmailOAuthConfig } from '@/integrations/gmail/oauth';

/**
 * The fresh-token seam over PGlite (2026-12-09): the stored Gmail access
 * token dies about an hour after consent, so expiry must trigger a refresh
 * through the row's refresh token — and a row without one must fall back
 * to the stored token instead of crashing.
 */

const CONFIG: GmailOAuthConfig = {
  googleClientId: 'client-id',
  googleClientSecret: 'client-secret',
};
const NOW = new Date('2026-12-09T12:00:00Z');

describe('ensureFreshGmailToken over PGlite', () => {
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

  async function connectGmail(input: {
    accessToken?: string;
    refreshToken?: string;
    accessTokenExpiresAt?: Date;
  }) {
    await saveConnectorCredentials(db, {
      organizationId,
      kind: 'gmail',
      state: 'connected',
      scopes: 'read,send',
      externalAccount: 'support@acme.example',
      ...input,
    });
  }

  const noNetworkFetch = () => {
    throw new Error('Google must not be called for an unexpired token.');
  };

  it('returns the stored token untouched while it is still young', async () => {
    await connectGmail({
      accessToken: 'at-young',
      refreshToken: 'rt-1',
      // Inside the five-minute refresh margin's safe side.
      accessTokenExpiresAt: new Date(NOW.getTime() + 30 * 60 * 1000),
    });
    const token = await ensureFreshGmailToken(db, organizationId, {
      now: NOW,
      config: CONFIG,
      fetchImpl: noNetworkFetch,
    });
    expect(token).toBe('at-young');
  });

  it('refreshes an expired token through the stored refresh token and records the new expiry', async () => {
    await connectGmail({
      accessToken: 'at-dead',
      refreshToken: 'rt-1',
      accessTokenExpiresAt: new Date(NOW.getTime() - 60 * 1000),
    });
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ access_token: 'at-fresh', expires_in: 3599 }), {
        status: 200,
      })) as typeof fetch;
    const token = await ensureFreshGmailToken(db, organizationId, {
      now: NOW,
      config: CONFIG,
      fetchImpl,
    });
    expect(token).toBe('at-fresh');
    // The refreshed credential is written back encrypted, so the next read or
    // send decrypts it without paying for another Google round-trip.
    const stored = await getConnectorCredentials(db, { organizationId, kind: 'gmail' });
    expect(stored?.accessToken).toBeTruthy();
    expect(isEncryptedCredential(stored!.accessToken!)).toBe(true);
    expect(stored?.accessToken).not.toContain('at-fresh');
    expect(stored?.accessTokenExpiresAt?.getTime()).toBe(NOW.getTime() + 3599 * 1000);
    // Google does not rotate the refresh token on this grant; it stays readable.
    const decoded = await readConnectorCredentials(db, { organizationId, kind: 'gmail' });
    expect(decoded?.accessToken).toBe('at-fresh');
    expect(decoded?.refreshToken).toBe('rt-1');
  });

  it('refreshes inside the five-minute margin, before the token is actually dead', async () => {
    await connectGmail({
      accessToken: 'at-dying',
      refreshToken: 'rt-1',
      accessTokenExpiresAt: new Date(NOW.getTime() + 2 * 60 * 1000),
    });
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ access_token: 'at-fresh', expires_in: 3600 }), {
        status: 200,
      })) as typeof fetch;
    const token = await ensureFreshGmailToken(db, organizationId, {
      now: NOW,
      config: CONFIG,
      fetchImpl,
    });
    expect(token).toBe('at-fresh');
  });

  it('hands back the stored token when no refresh token exists, without crashing', async () => {
    // The re-consent shape: Google reissues no refresh token, so the row
    // carries only the short-lived credential. A missing credential is an
    // ordinary Gmail call failure waiting to happen — never a crash here.
    await connectGmail({
      accessToken: 'at-only',
      accessTokenExpiresAt: new Date(NOW.getTime() - 60 * 1000),
    });
    const token = await ensureFreshGmailToken(db, organizationId, {
      now: NOW,
      config: CONFIG,
      fetchImpl: noNetworkFetch,
    });
    expect(token).toBe('at-only');
  });

  it('refreshes a legacy row once — no recorded expiry means the token predates tracking', async () => {
    // Every row that predates this column holds an access token at least an
    // hour old, so "unknown expiry" means "almost certainly dead": refresh
    // once, and the written-back expiry makes it a tracked row forever after.
    await connectGmail({ accessToken: 'at-legacy', refreshToken: 'rt-1' });
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ access_token: 'at-fresh', expires_in: 3600 }), {
        status: 200,
      })) as typeof fetch;
    const token = await ensureFreshGmailToken(db, organizationId, {
      now: NOW,
      config: CONFIG,
      fetchImpl,
    });
    expect(token).toBe('at-fresh');
    const stored = await getConnectorCredentials(db, { organizationId, kind: 'gmail' });
    expect(stored?.accessTokenExpiresAt).not.toBeNull();
  });

  /**
   * Legacy rows (pre-expiry-column) without a refresh token: expiry unknown
   * AND nothing to refresh with — hand back the stored token and let a
   * failing Gmail call say so, exactly the no-crash contract.
   */
  it('hands back the stored token for a legacy row without a refresh token, without crashing', async () => {
    await connectGmail({ accessToken: 'at-legacy' });
    const token = await ensureFreshGmailToken(db, organizationId, {
      now: NOW,
      config: CONFIG,
      fetchImpl: noNetworkFetch,
    });
    expect(token).toBe('at-legacy');
  });

  it('propagates a refresh Google refuses, instead of returning the dead token', async () => {
    await connectGmail({
      accessToken: 'at-dead',
      refreshToken: 'rt-revoked',
      accessTokenExpiresAt: new Date(NOW.getTime() - 60 * 1000),
    });
    const fetchImpl = (async () => new Response('revoked', { status: 400 })) as typeof fetch;
    await expect(
      ensureFreshGmailToken(db, organizationId, { now: NOW, config: CONFIG, fetchImpl }),
    ).rejects.toThrow('Google token refresh failed (400).');
  });

  it('says nothing to send for a row without an access token', async () => {
    await connectGmail({ refreshToken: 'rt-1' });
    const token = await ensureFreshGmailToken(db, organizationId, {
      now: NOW,
      config: CONFIG,
      fetchImpl: noNetworkFetch,
    });
    expect(token).toBeUndefined();
  });
});
