import { randomBytes } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { answerUnsortedEverywhere } from '@/core/ami/answer';
import { amiLiveConnectorsForOrganization } from '@/core/ami/connectors';
import { disconnectConnector, mapJoinedSlackChannel } from '@/core/connectors/connect';
import {
  ENCRYPT_ON_WRITE,
  readConnectedSlackCredentials,
  readConnectorAccessToken,
  readConnectorCredentials,
  saveConnectedConnector,
  saveConnectorCredentials,
  saveRefreshedAccessToken,
} from '@/core/connectors/credentials';
import {
  CredentialDecryptionError,
  encryptCredential,
  isEncryptedCredential,
  type CredentialKeyEntry,
} from '@/core/connectors/crypto';
import { ensureFreshGmailToken } from '@/core/connectors/gmail-token';
import {
  flockLiveConnectors,
  flockPullRequest,
  githubConnectorForWorkspace,
} from '@/core/flocks/connectors';
import { checkAllFlockLandings } from '@/core/flocks/landings';
import { syncGmailEverywhere } from '@/core/gmail-sync/service';
import {
  MISSING_CONSENT_TOKEN_ERROR,
  fetchRecentMailPreview,
  runSetupRead,
} from '@/core/setup/service';
import { MAIL_PREVIEW_ERROR, SETUP_READ_ERROR } from '@/core/shared/text';
import { getConnectorCredentials } from '@/data-access/connector-credentials';
import { getConnectorByKind, getConnectorByWidgetKey } from '@/data-access/inbox';
import { getConnector, listConnectors, type ConnectorRow } from '@/data-access/setup';
import {
  connector,
  conversation,
  customer,
  flock,
  flockIssue,
  flockReturnFlight,
  organization,
  pigeonhole,
  slackChannel,
} from '@/db/schema';
import { truncateAll } from '@/db/seed/helpers';
import { createAmiDouble } from '@/emulated/ami-double';
import { DEV_ONLY_CREDENTIAL_KEY, type Env } from '@/env';
import {
  buildConversation,
  buildCustomer,
  buildOrganization,
  buildPigeonhole,
} from '@/testing/factories';
import { testDb } from '@/testing/testDb';

const HOUR_MS = 60 * 60 * 1000;

function futureExpiry(hours = 1): Date {
  return new Date(Date.now() + hours * HOUR_MS);
}

function pastExpiry(msAgo = 60_000): Date {
  return new Date(Date.now() - msAgo);
}

function must<T>(value: T | undefined, label: string): T {
  if (value === undefined) throw new Error(`Expected ${label}`);
  return value;
}

function captureConsole() {
  const entries: unknown[][] = [];
  const spies = (['log', 'warn', 'error'] as const).map((level) =>
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      entries.push(args);
    }),
  );
  return {
    entries,
    text: () =>
      entries
        .map((args) =>
          args.map((part) => (typeof part === 'string' ? part : JSON.stringify(part))).join(' '),
        )
        .join('\n'),
    restore: () => {
      for (const spy of spies) spy.mockRestore();
    },
  };
}

describe('connector credentials seam over PGlite', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let siblingOrgId: string;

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
  });

  it('encrypts writes and requires encrypted reads for all 5 connectors including rotated keys', async () => {
    expect(ENCRYPT_ON_WRITE).toBe(true);

    const key1: CredentialKeyEntry = { id: 'k1', key: randomBytes(32) };
    const key2: CredentialKeyEntry = { id: 'k2', key: randomBytes(32) };

    // Encrypted writes via the seam for all five credential-bearing connectors.
    await saveConnectorCredentials(db, {
      organizationId: orgId,
      kind: 'gmail',
      state: 'connected',
      scopes: 'read,send',
      externalAccount: 'support@acme.example',
      accessToken: 'ya29.gmail-access',
      refreshToken: '1//gmail-refresh',
      accessTokenExpiresAt: futureExpiry(1),
    });
    await saveConnectedConnector(db, orgId, 'slack', {
      state: 'connected',
      scopes: 'read, post',
      externalAccount: 'Acme Slack',
      accessToken: 'xoxb-acme-slack-token',
    });
    await saveConnectedConnector(db, orgId, 'stripe', {
      state: 'connected',
      scopes: 'read charges',
      externalAccount: 'Acme Stripe',
      accessToken: 'rk_test_acme_stripe_key',
    });
    await saveConnectedConnector(db, orgId, 'notion', {
      state: 'connected',
      scopes: 'read only',
      externalAccount: '42 pages',
      accessToken: 'secret_notion_acme_token',
    });
    await saveConnectedConnector(db, orgId, 'github', {
      state: 'connected',
      scopes: 'issues, pull requests',
      externalAccount: 'acme-org',
      accessToken: '12345678',
    });

    // Verify raw stored columns carry pgn1. ciphertext and never contain the raw tokens.
    const rawExpected = [
      { kind: 'gmail' as const, access: 'ya29.gmail-access', refresh: '1//gmail-refresh' },
      { kind: 'slack' as const, access: 'xoxb-acme-slack-token' },
      { kind: 'stripe' as const, access: 'rk_test_acme_stripe_key' },
      { kind: 'notion' as const, access: 'secret_notion_acme_token' },
      { kind: 'github' as const, access: '12345678' },
    ];
    for (const item of rawExpected) {
      const rawRow = await getConnectorCredentials(db, { organizationId: orgId, kind: item.kind });
      expect(rawRow?.accessToken).toBeTruthy();
      expect(isEncryptedCredential(rawRow!.accessToken!)).toBe(true);
      expect(rawRow?.accessToken).not.toContain(item.access);
      if (item.refresh) {
        expect(rawRow?.refreshToken).toBeTruthy();
        expect(isEncryptedCredential(rawRow!.refreshToken!)).toBe(true);
        expect(rawRow?.refreshToken).not.toContain(item.refresh);
      }
    }

    // Encrypted values round-trip cleanly through the credentials seam.
    const gmailEncRead = await readConnectorCredentials(db, {
      organizationId: orgId,
      kind: 'gmail',
    });
    expect(gmailEncRead?.accessToken).toBe('ya29.gmail-access');
    expect(gmailEncRead?.refreshToken).toBe('1//gmail-refresh');
    expect(await readConnectorAccessToken(db, { organizationId: orgId, kind: 'slack' })).toBe(
      'xoxb-acme-slack-token',
    );
    expect(await readConnectorAccessToken(db, { organizationId: orgId, kind: 'stripe' })).toBe(
      'rk_test_acme_stripe_key',
    );
    expect(await readConnectorAccessToken(db, { organizationId: orgId, kind: 'notion' })).toBe(
      'secret_notion_acme_token',
    );
    expect(await readConnectorAccessToken(db, { organizationId: orgId, kind: 'github' })).toBe(
      '12345678',
    );

    // Pre-seeded pgn1. ciphertexts (encrypted under key1) decrypt via rotated key ring [key2, key1]
    // for all five connector types.
    const encryptedRows = [
      {
        kind: 'gmail' as const,
        accessToken: 'ya29.enc-gmail-access',
        refreshToken: '1//enc-gmail-refresh',
      },
      { kind: 'slack' as const, accessToken: 'xoxb-enc-slack' },
      { kind: 'stripe' as const, accessToken: 'rk_test_enc_stripe' },
      { kind: 'notion' as const, accessToken: 'secret_enc_notion' },
      { kind: 'github' as const, accessToken: '98765432' },
    ];

    for (const item of encryptedRows) {
      const encAccess = encryptCredential(
        item.accessToken,
        { organizationId: siblingOrgId, kind: item.kind, column: 'access_token' },
        [key1],
      );
      const encRefresh = item.refreshToken
        ? encryptCredential(
            item.refreshToken,
            { organizationId: siblingOrgId, kind: item.kind, column: 'refresh_token' },
            [key1],
          )
        : null;
      expect(isEncryptedCredential(encAccess)).toBe(true);

      await db.insert(connector).values({
        id: `cnx-${siblingOrgId}-${item.kind}`,
        organizationId: siblingOrgId,
        kind: item.kind,
        state: 'connected',
        accessToken: encAccess,
        refreshToken: encRefresh,
        accessTokenExpiresAt: item.kind === 'gmail' ? pastExpiry() : null,
      });
    }

    const rotatedRing = [key2, key1];
    const gmailEnc = await readConnectorCredentials(
      db,
      { organizationId: siblingOrgId, kind: 'gmail' },
      { keys: rotatedRing },
    );
    expect(gmailEnc?.accessToken).toBe('ya29.enc-gmail-access');
    expect(gmailEnc?.refreshToken).toBe('1//enc-gmail-refresh');
    expect(
      await readConnectorAccessToken(
        db,
        { organizationId: siblingOrgId, kind: 'slack' },
        { keys: rotatedRing },
      ),
    ).toBe('xoxb-enc-slack');
    expect(
      await readConnectorAccessToken(
        db,
        { organizationId: siblingOrgId, kind: 'stripe' },
        { keys: rotatedRing },
      ),
    ).toBe('rk_test_enc_stripe');
    expect(
      await readConnectorAccessToken(
        db,
        { organizationId: siblingOrgId, kind: 'notion' },
        { keys: rotatedRing },
      ),
    ).toBe('secret_enc_notion');
    expect(
      await readConnectorAccessToken(
        db,
        { organizationId: siblingOrgId, kind: 'github' },
        { keys: rotatedRing },
      ),
    ).toBe('98765432');

    // Gmail token refresh works when stored refresh token is encrypted.
    const refreshed = await ensureFreshGmailToken(db, siblingOrgId, {
      now: new Date(),
      keys: rotatedRing,
      config: { googleClientId: 'cid', googleClientSecret: 'csec' },
      fetchImpl: (async (_url, init) => {
        const body = String(init?.body ?? '');
        expect(body).toContain(encodeURIComponent('1//enc-gmail-refresh'));
        return new Response(JSON.stringify({ access_token: 'ya29.refreshed', expires_in: 3600 }), {
          status: 200,
        });
      }) as typeof fetch,
    });
    expect(refreshed).toBe('ya29.refreshed');

    // saveRefreshedAccessToken updates access token without touching refresh token.
    await saveRefreshedAccessToken(db, {
      organizationId: orgId,
      kind: 'gmail',
      accessToken: 'ya29.manual-refresh',
      accessTokenExpiresAt: futureExpiry(2),
    });
    const afterRefresh = await readConnectorCredentials(db, {
      organizationId: orgId,
      kind: 'gmail',
    });
    expect(afterRefresh?.accessToken).toBe('ya29.manual-refresh');
    expect(afterRefresh?.refreshToken).toBe('1//gmail-refresh');
  });

  it('enforces state === connected on Slack and all credential reads, and narrows ConnectorRow queries', async () => {
    // Seed a Slack row that still has a token in DB but is NOT connected.
    await db.insert(connector).values([
      {
        id: 'cnx-slack-disconnected',
        organizationId: orgId,
        kind: 'slack',
        state: 'not_connected',
        accessToken: 'xoxb-stale-should-not-be-read',
      },
      {
        id: 'cnx-gmail-connected',
        organizationId: orgId,
        kind: 'gmail',
        state: 'connected',
        externalAccount: 'support@acme.example',
        accessToken: encryptCredential(
          'ya29.secret',
          { organizationId: orgId, kind: 'gmail', column: 'access_token' },
          [DEV_ONLY_CREDENTIAL_KEY],
        ),
        refreshToken: encryptCredential(
          '1//secret',
          { organizationId: orgId, kind: 'gmail', column: 'refresh_token' },
          [DEV_ONLY_CREDENTIAL_KEY],
        ),
        accessTokenExpiresAt: futureExpiry(1),
      },
      {
        id: 'cnx-widget-connected',
        organizationId: orgId,
        kind: 'chat_widget',
        state: 'connected',
        widgetKey: 'wk-public-key',
      },
    ]);

    expect(
      await readConnectorAccessToken(db, { organizationId: orgId, kind: 'slack' }),
    ).toBeUndefined();
    const live = await amiLiveConnectorsForOrganization(db, orgId);
    expect(live.slack).toBeDefined(); // emulated mode uses scripted double

    // Narrowed queries never return token columns.
    const rows: ConnectorRow[] = await listConnectors(db, orgId);
    const single: ConnectorRow | undefined = await getConnector(db, {
      organizationId: orgId,
      kind: 'gmail',
    });
    const byKind: ConnectorRow | undefined = await getConnectorByKind(db, orgId, 'gmail');
    const byWidget: ConnectorRow | undefined = await getConnectorByWidgetKey(db, 'wk-public-key');

    for (const row of [...rows, single, byKind, byWidget]) {
      expect(row).toBeDefined();
      expect(Object.keys(row as Record<string, unknown>)).not.toContain('accessToken');
      expect(Object.keys(row as Record<string, unknown>)).not.toContain('refreshToken');
      expect(Object.keys(row as Record<string, unknown>)).not.toContain('accessTokenExpiresAt');
    }
  });

  it('clears accessToken, refreshToken, and accessTokenExpiresAt to NULL on disconnect and reconnect', async () => {
    await saveConnectorCredentials(db, {
      organizationId: orgId,
      kind: 'gmail',
      state: 'connected',
      scopes: 'read,send',
      externalAccount: 'support@acme.example',
      accessToken: 'ya29.to-clear',
      refreshToken: '1//to-clear',
      accessTokenExpiresAt: futureExpiry(1),
    });

    await disconnectConnector(db, { organizationId: orgId, kind: 'gmail' });

    const [rawAfterDisconnect] = await db
      .select()
      .from(connector)
      .where(and(eq(connector.organizationId, orgId), eq(connector.kind, 'gmail')));
    expect(rawAfterDisconnect?.state).toBe('not_connected');
    expect(rawAfterDisconnect?.accessToken).toBeNull();
    expect(rawAfterDisconnect?.refreshToken).toBeNull();
    expect(rawAfterDisconnect?.accessTokenExpiresAt).toBeNull();

    // Seed stale refreshToken + expiry, then reconnect via saveConnectedConnector without them.
    await saveConnectorCredentials(db, {
      organizationId: orgId,
      kind: 'slack',
      state: 'connected',
      accessToken: 'xoxb-old',
      refreshToken: 'stale-rt',
      accessTokenExpiresAt: futureExpiry(1),
    });
    await saveConnectedConnector(db, orgId, 'slack', {
      state: 'connected',
      scopes: 'read, post',
      externalAccount: 'Acme Slack',
      accessToken: 'xoxb-new',
    });

    const rawAfterReconnect = await getConnectorCredentials(db, {
      organizationId: orgId,
      kind: 'slack',
    });
    expect(rawAfterReconnect?.accessToken).toBeTruthy();
    expect(isEncryptedCredential(rawAfterReconnect!.accessToken!)).toBe(true);
    expect(rawAfterReconnect?.accessToken).not.toContain('xoxb-new');
    expect(await readConnectorAccessToken(db, { organizationId: orgId, kind: 'slack' })).toBe(
      'xoxb-new',
    );
    expect(rawAfterReconnect?.refreshToken).toBeNull();
    expect(rawAfterReconnect?.accessTokenExpiresAt).toBeNull();
  });

  it('fails closed on unprefixed stored tokens, throws CredentialDecryptionError when requested, and marks connector needs_attention', async () => {
    const unprefixedSlack = 'xoxb-unprefixed-secret-token-1234';
    const unprefixedRefresh = '1//unprefixed-refresh-secret-5678';
    const encryptedGmailAccess = encryptCredential(
      'ya29.valid-encrypted-access',
      { organizationId: orgId, kind: 'gmail', column: 'access_token' },
      [DEV_ONLY_CREDENTIAL_KEY],
    );
    const healthySiblingSlack = encryptCredential(
      'xoxb-sibling-valid-encrypted',
      { organizationId: siblingOrgId, kind: 'slack', column: 'access_token' },
      [DEV_ONLY_CREDENTIAL_KEY],
    );

    await db.insert(connector).values([
      {
        id: 'cnx-unprefixed-slack',
        organizationId: orgId,
        kind: 'slack',
        state: 'connected',
        accessToken: unprefixedSlack,
      },
      {
        id: 'cnx-unprefixed-gmail-refresh',
        organizationId: orgId,
        kind: 'gmail',
        state: 'connected',
        accessToken: encryptedGmailAccess,
        refreshToken: unprefixedRefresh,
      },
      {
        id: 'cnx-healthy-sibling-slack',
        organizationId: siblingOrgId,
        kind: 'slack',
        state: 'connected',
        accessToken: healthySiblingSlack,
      },
    ]);

    const logs = captureConsole();
    try {
      // Graceful read returns undefined and marks the connector needs_attention.
      expect(
        await readConnectorAccessToken(db, { organizationId: orgId, kind: 'slack' }),
      ).toBeUndefined();
      expect((await getConnector(db, { organizationId: orgId, kind: 'slack' }))?.state).toBe(
        'needs_attention',
      );

      // Reset to connected and verify throwOnDecryptionError throws CredentialDecryptionError.
      await db
        .update(connector)
        .set({ state: 'connected' })
        .where(eq(connector.id, 'cnx-unprefixed-slack'));
      await expect(
        readConnectorCredentials(
          db,
          { organizationId: orgId, kind: 'slack' },
          { throwOnDecryptionError: true },
        ),
      ).rejects.toMatchObject({
        name: 'CredentialDecryptionError',
        organizationId: orgId,
        kind: 'slack',
        column: 'access_token',
        reason: 'malformed_format',
      });
      expect((await getConnector(db, { organizationId: orgId, kind: 'slack' }))?.state).toBe(
        'needs_attention',
      );

      // Unprefixed refreshToken alongside an encrypted accessToken also fails closed.
      await expect(
        readConnectorCredentials(
          db,
          { organizationId: orgId, kind: 'gmail' },
          { throwOnDecryptionError: true },
        ),
      ).rejects.toMatchObject({
        name: 'CredentialDecryptionError',
        organizationId: orgId,
        kind: 'gmail',
        column: 'refresh_token',
        reason: 'malformed_format',
      });
      expect((await getConnector(db, { organizationId: orgId, kind: 'gmail' }))?.state).toBe(
        'needs_attention',
      );

      // Cross-workspace Slack scan skips the unprefixed row, marks it needs_attention,
      // and still returns healthy encrypted workspaces.
      await db
        .update(connector)
        .set({ state: 'connected' })
        .where(eq(connector.id, 'cnx-unprefixed-slack'));
      const slackCreds = await readConnectedSlackCredentials(db);
      expect(slackCreds).toEqual([
        {
          id: 'cnx-healthy-sibling-slack',
          organizationId: siblingOrgId,
          accessToken: 'xoxb-sibling-valid-encrypted',
        },
      ]);
      expect((await getConnector(db, { organizationId: orgId, kind: 'slack' }))?.state).toBe(
        'needs_attention',
      );

      // Structured logs never leak the unprefixed token values.
      const combined = logs.text();
      expect(combined).not.toContain(unprefixedSlack);
      expect(combined).not.toContain(unprefixedRefresh);
      expect(combined).not.toContain('xoxb-sibling-valid-encrypted');
    } finally {
      logs.restore();
    }
  });

  it('marks connector needs_attention on corrupted ciphertext and logs only { organizationId, kind, reason } without leaking secrets', async () => {
    const secretPlaintext = 'xoxb-ultra-secret-token-value-9999';
    const wrongKey: CredentialKeyEntry = { id: 'wrong', key: randomBytes(32) };
    const encryptedWithWrongKey = encryptCredential(
      secretPlaintext,
      { organizationId: orgId, kind: 'slack', column: 'access_token' },
      [wrongKey],
    );
    // Also test cross-organization AAD transplant using the active dev key.
    const transplantedCiphertext = encryptCredential(
      'rk_test_transplanted_secret_7777',
      { organizationId: siblingOrgId, kind: 'stripe', column: 'access_token' },
      [DEV_ONLY_CREDENTIAL_KEY],
    );

    await db.insert(connector).values([
      {
        id: 'cnx-corrupt-slack',
        organizationId: orgId,
        kind: 'slack',
        state: 'connected',
        accessToken: encryptedWithWrongKey,
      },
      {
        id: 'cnx-transplanted-stripe',
        organizationId: orgId,
        kind: 'stripe',
        state: 'connected',
        accessToken: transplantedCiphertext,
      },
    ]);

    const logs = captureConsole();
    try {
      const slackToken = await readConnectorAccessToken(db, {
        organizationId: orgId,
        kind: 'slack',
      });
      expect(slackToken).toBeUndefined();

      const stripeToken = await readConnectorAccessToken(db, {
        organizationId: orgId,
        kind: 'stripe',
      });
      expect(stripeToken).toBeUndefined();

      // Connector states transitioned to needs_attention.
      const slackRow = await getConnector(db, { organizationId: orgId, kind: 'slack' });
      const stripeRow = await getConnector(db, { organizationId: orgId, kind: 'stripe' });
      expect(slackRow?.state).toBe('needs_attention');
      expect(stripeRow?.state).toBe('needs_attention');

      // Log assertions: structured metadata logged, zero secret or ciphertext substrings.
      expect(logs.entries).toContainEqual([
        'connector credential decryption failed',
        { organizationId: orgId, kind: 'slack', reason: 'unknown_key_id' },
      ]);
      expect(logs.entries).toContainEqual([
        'connector credential decryption failed',
        { organizationId: orgId, kind: 'stripe', reason: 'authentication_failed' },
      ]);
      const combined = logs.text();
      expect(combined).not.toContain(secretPlaintext);
      expect(combined).not.toContain('rk_test_transplanted_secret_7777');
      expect(combined).not.toContain(encryptedWithWrongKey);
      expect(combined).not.toContain(transplantedCiphertext);
      expect(combined).not.toContain(wrongKey.key.toString('base64'));
      expect(combined).not.toContain(DEV_ONLY_CREDENTIAL_KEY.key.toString('base64'));
    } finally {
      logs.restore();
    }
  });

  it('handles missing token and corrupted ciphertext cleanly in setup read and preview', async () => {
    const prodEnv = {
      appEnv: 'production',
      aiGatewayApiKey: 'gw-key',
      aiGatewayModel: 'anthropic/claude-sonnet-4.5',
    } satisfies Pick<Env, 'appEnv' | 'aiGatewayApiKey' | 'aiGatewayModel'>;

    await saveConnectorCredentials(db, {
      organizationId: orgId,
      kind: 'gmail',
      state: 'connected',
      externalAccount: 'support@acme.example',
      accessToken: null,
    });
    expect(await runSetupRead(db, { env: prodEnv, organizationId: orgId })).toEqual({
      error: MISSING_CONSENT_TOKEN_ERROR,
    });
    expect(await fetchRecentMailPreview(db, { env: prodEnv, organizationId: orgId })).toEqual({
      error: MISSING_CONSENT_TOKEN_ERROR,
    });

    const badCiphertext = 'pgn1.dev.badiv.badct.badtag';
    await db
      .update(connector)
      .set({ accessToken: badCiphertext })
      .where(and(eq(connector.organizationId, orgId), eq(connector.kind, 'gmail')));

    const logs = captureConsole();
    try {
      expect(await runSetupRead(db, { env: prodEnv, organizationId: orgId })).toEqual({
        error: SETUP_READ_ERROR,
      });
      const rowAfterRead = await getConnector(db, { organizationId: orgId, kind: 'gmail' });
      expect(rowAfterRead?.state).toBe('needs_attention');

      // Re-arm connected with corrupted ciphertext to verify fetchRecentMailPreview too.
      await db
        .update(connector)
        .set({ state: 'connected', accessToken: badCiphertext })
        .where(and(eq(connector.organizationId, orgId), eq(connector.kind, 'gmail')));
      expect(await fetchRecentMailPreview(db, { env: prodEnv, organizationId: orgId })).toEqual({
        error: MAIL_PREVIEW_ERROR,
      });
      const rowAfterPreview = await getConnector(db, { organizationId: orgId, kind: 'gmail' });
      expect(rowAfterPreview?.state).toBe('needs_attention');
      expect(logs.text()).not.toContain(badCiphertext);
    } finally {
      logs.restore();
    }
  });

  it('isolates corrupted Slack ciphertext in mapJoinedSlackChannel without blocking sibling workspaces', async () => {
    const brokenCiphertext = 'pgn1.dev.tampered.cipher.tag';
    const healthyCiphertext = encryptCredential(
      'xoxb-sibling-healthy',
      { organizationId: siblingOrgId, kind: 'slack', column: 'access_token' },
      [DEV_ONLY_CREDENTIAL_KEY],
    );

    await db.insert(connector).values([
      {
        id: 'cnx-slack-broken',
        organizationId: orgId,
        kind: 'slack',
        state: 'connected',
        accessToken: brokenCiphertext,
      },
      {
        id: 'cnx-slack-healthy',
        organizationId: siblingOrgId,
        kind: 'slack',
        state: 'connected',
        accessToken: healthyCiphertext,
      },
    ]);

    const logs = captureConsole();
    try {
      const credentials = await readConnectedSlackCredentials(db);
      expect(credentials).toEqual([
        {
          id: 'cnx-slack-healthy',
          organizationId: siblingOrgId,
          accessToken: 'xoxb-sibling-healthy',
        },
      ]);

      // Reset orgId back to connected to verify mapJoinedSlackChannel end to end.
      await db
        .update(connector)
        .set({ state: 'connected' })
        .where(eq(connector.id, 'cnx-slack-broken'));

      const mapped = await mapJoinedSlackChannel(db, {
        channelId: 'C-ISOLATION-1',
        fetchImpl: (async (_url, init) => {
          const auth = new Headers(init?.headers).get('authorization');
          if (auth === 'Bearer xoxb-sibling-healthy') {
            return new Response(
              JSON.stringify({ ok: true, channel: { id: 'C-ISOLATION-1', name: 'customer-help' } }),
              { status: 200 },
            );
          }
          return new Response(JSON.stringify({ ok: false, error: 'channel_not_found' }), {
            status: 200,
          });
        }) as typeof fetch,
      });

      expect(mapped).toEqual({ action: 'mapped' });
      const brokenRow = await getConnector(db, { organizationId: orgId, kind: 'slack' });
      expect(brokenRow?.state).toBe('needs_attention');
      const channels = await db.select().from(slackChannel);
      expect(channels).toHaveLength(1);
      expect(channels[0]?.organizationId).toBe(siblingOrgId);
      expect(logs.text()).not.toContain(brokenCiphertext);
      expect(logs.text()).not.toContain('xoxb-sibling-healthy');
    } finally {
      logs.restore();
    }
  });

  it('isolates per-workspace failures in answerUnsortedEverywhere, checkAllFlockLandings, flockPullRequest, and syncGmailEverywhere', async () => {
    // 1. answerUnsortedEverywhere isolation
    const [holeA, holeB] = await db
      .insert(pigeonhole)
      .values([
        buildPigeonhole({ organizationId: orgId, sortOrder: 0 }),
        buildPigeonhole({ organizationId: siblingOrgId, sortOrder: 0 }),
      ])
      .returning();
    const [custA, custB] = await db
      .insert(customer)
      .values([
        buildCustomer({ organizationId: orgId }),
        buildCustomer({ organizationId: siblingOrgId }),
      ])
      .returning();
    const [convA, convB] = await db
      .insert(conversation)
      .values([
        buildConversation({
          organizationId: orgId,
          pigeonholeId: must(holeA, 'holeA').id,
          customerId: must(custA, 'custA').id,
          sortConfidence: null,
        }),
        buildConversation({
          organizationId: siblingOrgId,
          pigeonholeId: must(holeB, 'holeB').id,
          customerId: must(custB, 'custB').id,
          sortConfidence: null,
        }),
      ])
      .returning();

    const amiDouble = createAmiDouble({
      sorting: { pigeonholeId: must(holeB, 'holeB').id, confidence: 92 },
    });

    const logs = captureConsole();
    try {
      const catchUp = await answerUnsortedEverywhere(db, async (organizationId) => {
        if (organizationId === orgId) {
          throw new CredentialDecryptionError({
            organizationId,
            kind: 'stripe',
            column: 'access_token',
            reason: 'authentication_failed',
          });
        }
        return amiDouble;
      });
      expect(catchUp.workspaces).toBe(2);
      expect(catchUp.sorted).toBe(1);
      expect(catchUp.failed).toBe(1);

      const [convAReloaded] = await db
        .select()
        .from(conversation)
        .where(eq(conversation.id, must(convA, 'convA').id));
      const [convBReloaded] = await db
        .select()
        .from(conversation)
        .where(eq(conversation.id, must(convB, 'convB').id));
      expect(convAReloaded?.sortConfidence).toBeNull();
      expect(convBReloaded?.sortConfidence).toBe(92);

      // 2. flockPullRequest & checkAllFlockLandings isolation
      const badGithubCiphertext = 'pgn1.dev.bad.github.ciphertext';
      await db.insert(connector).values({
        id: 'cnx-gh-corrupt',
        organizationId: orgId,
        kind: 'github',
        state: 'connected',
        accessToken: badGithubCiphertext,
      });

      const prodGithubEnv = {
        appEnv: 'production' as const,
        githubAppId: 'app-1',
        githubPrivateKey: 'private-key',
      };
      const prResult = await flockPullRequest(db, prodGithubEnv, orgId, {
        repo: 'acme/app',
        issueNumber: 42,
      });
      expect(prResult).toBeNull();
      expect((await getConnector(db, { organizationId: orgId, kind: 'github' }))?.state).toBe(
        'needs_attention',
      );
      expect(await githubConnectorForWorkspace(db, prodGithubEnv, orgId)).toBeNull();

      // Seed two open flocks with issues: orgId fails buildGithub, siblingOrgId lands.
      await db.insert(flock).values([
        {
          id: 'flk-broken',
          organizationId: orgId,
          title: 'Broken workspace bug',
          fingerprint: 'fp-broken',
          status: 'in_the_air',
        },
        {
          id: 'flk-healthy',
          organizationId: siblingOrgId,
          title: 'Healthy workspace bug',
          fingerprint: 'fp-healthy',
          status: 'in_the_air',
        },
      ]);
      await db.insert(flockIssue).values([
        {
          id: 'fi-broken',
          organizationId: orgId,
          flockId: 'flk-broken',
          repo: 'acme/app',
          issueNumber: 1,
          issueStatus: 'shipped',
        },
        {
          id: 'fi-healthy',
          organizationId: siblingOrgId,
          flockId: 'flk-healthy',
          repo: 'sibling/app',
          issueNumber: 2,
          issueStatus: 'shipped',
        },
      ]);
      await db.insert(flockReturnFlight).values([
        {
          id: 'rf-healthy',
          organizationId: siblingOrgId,
          flockId: 'flk-healthy',
          armed: false,
        },
      ]);

      const landingSweep = await checkAllFlockLandings(
        db,
        async (organizationId) => {
          if (organizationId === orgId) {
            throw new CredentialDecryptionError({
              organizationId,
              kind: 'github',
              column: 'access_token',
              reason: 'authentication_failed',
            });
          }
          return null;
        },
        {},
      );
      expect(landingSweep.landed).toEqual(['flk-healthy']);
      expect(landingSweep.failed).toBe(1);

      // 3. syncGmailEverywhere isolation on corrupted ciphertext
      const badGmailCiphertext = 'pgn1.dev.bad.gmail.ciphertext';
      await db.insert(connector).values({
        id: 'cnx-gmail-corrupt',
        organizationId: orgId,
        kind: 'gmail',
        state: 'connected',
        accessToken: badGmailCiphertext,
      });
      const gmailSweep = await syncGmailEverywhere(db);
      expect(gmailSweep.workspaces).toBe(1);
      expect(gmailSweep.failed).toBe(1);
      expect((await getConnector(db, { organizationId: orgId, kind: 'gmail' }))?.state).toBe(
        'needs_attention',
      );

      // Ensure flockLiveConnectors also degrades cleanly in emulated mode.
      const flockLive = await flockLiveConnectors(db, siblingOrgId);
      expect(flockLive.delivery.slack).toBeDefined();

      expect(logs.text()).not.toContain(badGithubCiphertext);
      expect(logs.text()).not.toContain(badGmailCiphertext);
    } finally {
      logs.restore();
    }
  });
});
