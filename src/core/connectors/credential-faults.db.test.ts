import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

import { saveConnectedConnector, readConnectorCredentials } from './credentials';
import {
  armConnectorCredentialRevoke,
  connectorCredentialRevokeState,
  resetConnectorCredentialRevoke,
} from './credential-faults';
import { organization } from '@/db/schema';
import { truncateAll } from '@/db/seed/helpers';
import { getConnectorCredentials } from '@/data-access/connector-credentials';
import { buildOrganization } from '@/testing/factories';
import { testDb } from '@/testing/testDb';

/**
 * The preview-only revoke switch (Option B: break the stored credential)
 * must trip the real machinery and only the row the request names: the
 * corruption is a failed decryption on the next read, the mark comes from
 * handleDecryptionFailure (no status write here), and a sibling
 * workspace's row — on a shared database — stays connected.
 */

function must<T>(value: T | undefined, label: string): T {
  if (value === undefined) throw new Error(`Expected ${label}`);
  return value;
}

describe('the credential revoke fault switch over PGlite', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let siblingOrgId: string;
  let consoleCapture: ReturnType<typeof captureConsole>;

  function captureConsole() {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    return {
      restore: () => spy.mockRestore(),
    };
  }

  beforeEach(async () => {
    const opened = await testDb();
    db = opened.db;
    client = opened.client;
    consoleCapture = captureConsole();
    await truncateAll(db);
    const orgs = await db
      .insert(organization)
      .values([
        buildOrganization({
          name: 'Acme',
          supportAddress: 'support@acme.example',
          setupFinishedAt: new Date('2026-12-01T00:00:00Z'),
        }),
        buildOrganization({
          name: 'Sibling Co',
          supportAddress: 'support@sibling.example',
          setupFinishedAt: new Date('2026-12-01T00:00:00Z'),
        }),
      ])
      .returning();
    orgId = must(orgs[0], 'primary org').id;
    siblingOrgId = must(orgs[1], 'sibling org').id;

    await saveConnectedConnector(db, orgId, 'stripe', {
      state: 'connected',
      scopes: 'read charges',
      externalAccount: 'Acme Stripe',
      accessToken: 'rk_test_acme_stripe_key',
    });
    await saveConnectedConnector(db, siblingOrgId, 'stripe', {
      state: 'connected',
      scopes: 'read charges',
      externalAccount: 'Sibling Stripe',
      accessToken: 'rk_test_sibling_stripe_key',
    });
  });

  afterEach(() => {
    consoleCapture.restore();
    resetConnectorCredentialRevoke();
    void client.close();
  });

  it('corrupts the named row and marks it needs_attention through the real read path', async () => {
    const outcome = await armConnectorCredentialRevoke(db, {
      organizationId: orgId,
      kind: 'stripe',
    });
    expect(outcome.armed).toBe(true);

    const row = await getConnectorCredentials(db, { organizationId: orgId, kind: 'stripe' });
    expect(row?.state).toBe('needs_attention');
    // The stored ciphertext is no longer decryptable — not the raw key either.
    expect(row?.accessToken).not.toBe('rk_test_acme_stripe_key');
    expect(row?.accessToken).toContain('revoked-by-fault-switch');

    // The next read degrades the same way a genuinely revoked key does.
    const credentials = await readConnectorCredentials(db, {
      organizationId: orgId,
      kind: 'stripe',
    });
    expect(credentials).toBeUndefined();
  });

  it('reports the last arm for the route\'s GET and clears it on reset', async () => {
    expect(connectorCredentialRevokeState()).toBeUndefined();
    await armConnectorCredentialRevoke(db, { organizationId: orgId, kind: 'stripe' });
    expect(connectorCredentialRevokeState()).toEqual({
      kind: 'stripe',
      organizationId: orgId,
      markedAt: expect.any(String),
    });
    resetConnectorCredentialRevoke();
    expect(connectorCredentialRevokeState()).toBeUndefined();
  });

  it('touches only the workspace row the request names', async () => {
    await armConnectorCredentialRevoke(db, { organizationId: orgId, kind: 'stripe' });

    const sibling = await readConnectorCredentials(db, {
      organizationId: siblingOrgId,
      kind: 'stripe',
    });
    expect(sibling?.accessToken).toBe('rk_test_sibling_stripe_key');
    const siblingRow = await getConnectorCredentials(db, {
      organizationId: siblingOrgId,
      kind: 'stripe',
    });
    expect(siblingRow?.state).toBe('connected');
  });

  it('refuses a workspace with no stripe row and leaves nothing behind', async () => {
    const outcome = await armConnectorCredentialRevoke(db, {
      organizationId: 'no-such-workspace',
      kind: 'stripe',
    });
    expect(outcome).toEqual({ armed: false, reason: 'missing_row' });
    expect(connectorCredentialRevokeState()).toBeUndefined();
  });

  it('refuses a row that is not connected and leaves its state alone', async () => {
    await saveConnectedConnector(db, orgId, 'notion', {
      state: 'needs_attention',
      scopes: 'read only',
      externalAccount: '42 pages',
      accessToken: 'secret_notion_token',
    });
    const outcome = await armConnectorCredentialRevoke(db, {
      organizationId: orgId,
      kind: 'notion',
    });
    expect(outcome).toEqual({ armed: false, reason: 'not_connected' });

    const row = await getConnectorCredentials(db, { organizationId: orgId, kind: 'notion' });
    expect(row?.state).toBe('needs_attention');
    expect(row?.accessToken).not.toContain('revoked-by-fault-switch');
  });
});
