import { randomBytes } from 'node:crypto';
import { and, eq, isNotNull, notLike, or, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  formatCredentialBackfillSummary,
  parseCredentialBackfillArgs,
  requireExplicitCredentialKeys,
  runCredentialBackfill,
} from '../../scripts/db/encrypt-credentials';
import { readConnectorCredentials, saveRefreshedAccessToken } from '@/core/connectors/credentials';
import {
  decryptCredential,
  encryptCredential,
  getEncryptedCredentialKeyId,
  isEncryptedCredential,
  type CredentialKeyEntry,
} from '@/core/connectors/crypto';
import { account, connector, organization, user } from '@/db/schema';
import { truncateAll } from '@/db/seed/helpers';
import { DEV_ONLY_CREDENTIAL_KEY } from '@/env';
import { buildOrganization, buildUser } from '@/testing/factories';
import { testDb } from '@/testing/testDb';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function must<T>(value: T | undefined, label: string): T {
  if (value === undefined) throw new Error(`Expected ${label}`);
  return value;
}

describe('scripts/db/encrypt-credentials.ts over PGlite', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let client: Awaited<ReturnType<typeof testDb>>['client'];
  let orgId: string;
  let userId: string;
  let key1: CredentialKeyEntry;
  let key2: CredentialKeyEntry;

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
    const [u] = await db.insert(user).values(buildUser()).returning();
    orgId = must(org, 'org').id;
    userId = must(u, 'user').id;
    key1 = { id: 'k1', key: randomBytes(32) };
    key2 = { id: 'k2', key: randomBytes(32) };
  });

  it('parses CLI flags with dry-run default', () => {
    expect(parseCredentialBackfillArgs([])).toEqual({ apply: false, reencrypt: false });
    expect(parseCredentialBackfillArgs(['--apply'])).toEqual({ apply: true, reencrypt: false });
    expect(parseCredentialBackfillArgs(['--reencrypt'])).toEqual({
      apply: false,
      reencrypt: true,
    });
    expect(parseCredentialBackfillArgs(['--reencrypt', '--apply'])).toEqual({
      apply: true,
      reencrypt: true,
    });
  });

  it('refuses to run without an explicit CREDENTIAL_ENCRYPTION_KEYS or with the dev fallback key', () => {
    expect(() => requireExplicitCredentialKeys({})).toThrow(/CREDENTIAL_ENCRYPTION_KEYS/);
    expect(() => requireExplicitCredentialKeys({ CREDENTIAL_ENCRYPTION_KEYS: '   ' })).toThrow(
      /CREDENTIAL_ENCRYPTION_KEYS/,
    );
    expect(() =>
      requireExplicitCredentialKeys({
        CREDENTIAL_ENCRYPTION_KEYS: `dev:${DEV_ONLY_CREDENTIAL_KEY.key.toString('base64')}`,
      }),
    ).toThrow(/development fallback key/);

    const parsed = requireExplicitCredentialKeys({
      CREDENTIAL_ENCRYPTION_KEYS: `k1:${key1.key.toString('base64')}`,
    });
    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.id).toBe('k1');
    expect(parsed[0]?.key.equals(key1.key)).toBe(true);
  });

  it('dry-run reports counts without writing, --apply encrypts connectors and nulls Google accounts, and second --apply is a no-op', async () => {
    const seededTokens = {
      gmailAccess: 'ya29.backfill-gmail-access',
      gmailRefresh: '1//backfill-gmail-refresh',
      slackAccess: 'xoxb-backfill-slack-token',
      stripeAccess: 'rk_test_backfill_stripe',
      notionAccess: 'secret_backfill_notion',
      githubInstall: '87654321',
      googleAccAccess: 'ya29.google-signin-access',
      googleAccRefresh: '1//google-signin-refresh',
      googleAccIdToken: 'eyJhbGciOiJSUzI1NiJ9.fake-id-token',
    };

    await db.insert(connector).values([
      {
        id: 'cnx-gmail',
        organizationId: orgId,
        kind: 'gmail',
        state: 'connected',
        accessToken: seededTokens.gmailAccess,
        refreshToken: seededTokens.gmailRefresh,
        accessTokenExpiresAt: new Date(Date.now() + HOUR_MS),
      },
      {
        id: 'cnx-slack',
        organizationId: orgId,
        kind: 'slack',
        state: 'connected',
        accessToken: seededTokens.slackAccess,
      },
      {
        id: 'cnx-stripe',
        organizationId: orgId,
        kind: 'stripe',
        state: 'connected',
        accessToken: seededTokens.stripeAccess,
      },
      {
        id: 'cnx-notion',
        organizationId: orgId,
        kind: 'notion',
        state: 'connected',
        accessToken: seededTokens.notionAccess,
      },
      {
        id: 'cnx-github',
        organizationId: orgId,
        kind: 'github',
        state: 'connected',
        accessToken: seededTokens.githubInstall,
      },
      {
        id: 'cnx-widget',
        organizationId: orgId,
        kind: 'chat_widget',
        state: 'connected',
        widgetKey: 'wk-public',
      },
    ]);

    await db.insert(account).values([
      {
        id: 'acc-google-1',
        userId,
        accountId: 'google-sub-1',
        providerId: 'google',
        accessToken: seededTokens.googleAccAccess,
        refreshToken: seededTokens.googleAccRefresh,
        idToken: seededTokens.googleAccIdToken,
        accessTokenExpiresAt: new Date(Date.now() + HOUR_MS),
        refreshTokenExpiresAt: new Date(Date.now() + 30 * DAY_MS),
      },
      {
        id: 'acc-other-1',
        userId,
        accountId: 'credential-1',
        providerId: 'credential',
        password: 'hashed-password-untouched',
      },
    ]);

    // 1. Dry-run: reports counts, writes nothing, leaks zero token material.
    const drySummary = await runCredentialBackfill(db, {
      apply: false,
      reencrypt: false,
      keys: [key1],
    });
    expect(drySummary).toMatchObject({
      apply: false,
      reencrypt: false,
      activeKeyId: 'k1',
      connectorsScanned: 5,
      connectorsEligible: 5,
      connectorsUpdated: 0,
      connectorsSkippedCas: 0,
      connectorsAlreadyCurrent: 0,
      accessTokensEligible: 5,
      accessTokensUpdated: 0,
      refreshTokensEligible: 1,
      refreshTokensUpdated: 0,
      googleAccountsEligible: 1,
      googleAccountsCleared: 0,
    });

    const dryReport = formatCredentialBackfillSummary(drySummary);
    expect(dryReport).toContain('dry run only');
    for (const secret of Object.values(seededTokens)) {
      expect(dryReport).not.toContain(secret);
    }
    expect(dryReport).not.toContain(key1.key.toString('base64'));
    expect(dryReport).not.toContain('pgn1.');

    // Database is untouched after dry run.
    const [gmailBeforeApply] = await db
      .select()
      .from(connector)
      .where(eq(connector.id, 'cnx-gmail'));
    expect(gmailBeforeApply?.accessToken).toBe(seededTokens.gmailAccess);
    const [accBeforeApply] = await db.select().from(account).where(eq(account.id, 'acc-google-1'));
    expect(accBeforeApply?.idToken).toBe(seededTokens.googleAccIdToken);

    // 2. Apply: encrypts all connector credentials and nulls Google account columns.
    const applySummary = await runCredentialBackfill(db, {
      apply: true,
      reencrypt: false,
      keys: [key1],
    });
    expect(applySummary).toMatchObject({
      apply: true,
      connectorsScanned: 5,
      connectorsEligible: 5,
      connectorsUpdated: 5,
      connectorsSkippedCas: 0,
      accessTokensUpdated: 5,
      refreshTokensUpdated: 1,
      googleAccountsEligible: 1,
      googleAccountsCleared: 1,
    });

    const applyReport = formatCredentialBackfillSummary(applySummary);
    for (const secret of Object.values(seededTokens)) {
      expect(applyReport).not.toContain(secret);
    }
    expect(applyReport).not.toContain('pgn1.');

    // Audit SQL check: zero unprefixed connector tokens remain.
    const [unprefixedCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(connector)
      .where(
        or(
          and(isNotNull(connector.accessToken), notLike(connector.accessToken, 'pgn1.%')),
          and(isNotNull(connector.refreshToken), notLike(connector.refreshToken, 'pgn1.%')),
        ),
      );
    expect(unprefixedCount?.count).toBe(0);

    // Every connector decrypts cleanly through the credentials seam with key1.
    const gmailRead = await readConnectorCredentials(
      db,
      { organizationId: orgId, kind: 'gmail' },
      { keys: [key1] },
    );
    expect(gmailRead?.accessToken).toBe(seededTokens.gmailAccess);
    expect(gmailRead?.refreshToken).toBe(seededTokens.gmailRefresh);

    const expectedByKind = [
      { kind: 'slack' as const, value: seededTokens.slackAccess },
      { kind: 'stripe' as const, value: seededTokens.stripeAccess },
      { kind: 'notion' as const, value: seededTokens.notionAccess },
      { kind: 'github' as const, value: seededTokens.githubInstall },
    ];
    for (const item of expectedByKind) {
      const read = await readConnectorCredentials(
        db,
        { organizationId: orgId, kind: item.kind },
        { keys: [key1] },
      );
      expect(read?.accessToken).toBe(item.value);
    }

    // Google account token/expiry columns are all NULL; non-Google account untouched.
    const [googleAfter] = await db.select().from(account).where(eq(account.id, 'acc-google-1'));
    expect(googleAfter?.accessToken).toBeNull();
    expect(googleAfter?.refreshToken).toBeNull();
    expect(googleAfter?.idToken).toBeNull();
    expect(googleAfter?.accessTokenExpiresAt).toBeNull();
    expect(googleAfter?.refreshTokenExpiresAt).toBeNull();

    const [otherAfter] = await db.select().from(account).where(eq(account.id, 'acc-other-1'));
    expect(otherAfter?.password).toBe('hashed-password-untouched');

    // Snapshot ciphertexts before second --apply to prove idempotency.
    const [gmailAfterFirst] = await db
      .select({ accessToken: connector.accessToken, refreshToken: connector.refreshToken })
      .from(connector)
      .where(eq(connector.id, 'cnx-gmail'));

    // 3. Second --apply is a complete no-op.
    const secondSummary = await runCredentialBackfill(db, {
      apply: true,
      reencrypt: false,
      keys: [key1],
    });
    expect(secondSummary).toMatchObject({
      connectorsScanned: 5,
      connectorsEligible: 0,
      connectorsUpdated: 0,
      connectorsSkippedCas: 0,
      connectorsAlreadyCurrent: 5,
      googleAccountsEligible: 0,
      googleAccountsCleared: 0,
    });

    const [gmailAfterSecond] = await db
      .select({ accessToken: connector.accessToken, refreshToken: connector.refreshToken })
      .from(connector)
      .where(eq(connector.id, 'cnx-gmail'));
    expect(gmailAfterSecond).toEqual(gmailAfterFirst);
  });

  it('preserves a concurrent Gmail token refresh via compare-and-set', async () => {
    await db.insert(connector).values({
      id: 'cnx-gmail-race',
      organizationId: orgId,
      kind: 'gmail',
      state: 'connected',
      accessToken: 'ya29.old-before-refresh',
      refreshToken: '1//gmail-rt',
      accessTokenExpiresAt: new Date(Date.now() - 60_000),
    });

    const summary = await runCredentialBackfill(db, {
      apply: true,
      reencrypt: false,
      keys: [key1],
      beforeConnectorUpdate: async (connectorId) => {
        if (connectorId === 'cnx-gmail-race') {
          // Simulate a concurrent Gmail refresh writing a newer encrypted access token.
          await saveRefreshedAccessToken(
            db,
            {
              organizationId: orgId,
              kind: 'gmail',
              accessToken: 'ya29.concurrent-fresh-token',
              accessTokenExpiresAt: new Date(Date.now() + HOUR_MS),
            },
            { keys: [key1] },
          );
        }
      },
    });

    expect(summary).toMatchObject({
      connectorsEligible: 1,
      connectorsUpdated: 0,
      connectorsSkippedCas: 1,
      accessTokensUpdated: 0,
      refreshTokensUpdated: 0,
    });

    // The concurrent refresh won and was NOT overwritten by the stale backfill value.
    // A follow-up run now encrypts only the still-unprefixed refresh_token without touching access_token.
    const [rawBeforeFollowUp] = await db
      .select({ accessToken: connector.accessToken, refreshToken: connector.refreshToken })
      .from(connector)
      .where(eq(connector.id, 'cnx-gmail-race'));
    expect(isEncryptedCredential(rawBeforeFollowUp!.accessToken!)).toBe(true);
    expect(
      decryptCredential(
        rawBeforeFollowUp!.accessToken!,
        { organizationId: orgId, kind: 'gmail', column: 'access_token' },
        [key1],
      ),
    ).toBe('ya29.concurrent-fresh-token');
    expect(isEncryptedCredential(rawBeforeFollowUp!.refreshToken!)).toBe(false);
    expect(rawBeforeFollowUp?.refreshToken).toBe('1//gmail-rt');

    const followUp = await runCredentialBackfill(db, {
      apply: true,
      reencrypt: false,
      keys: [key1],
    });
    expect(followUp).toMatchObject({
      connectorsEligible: 1,
      connectorsUpdated: 1,
      accessTokensEligible: 0,
      accessTokensUpdated: 0,
      refreshTokensEligible: 1,
      refreshTokensUpdated: 1,
    });

    const [rawAfterFollowUp] = await db
      .select({ accessToken: connector.accessToken, refreshToken: connector.refreshToken })
      .from(connector)
      .where(eq(connector.id, 'cnx-gmail-race'));
    expect(rawAfterFollowUp?.accessToken).toBe(rawBeforeFollowUp?.accessToken);
    expect(isEncryptedCredential(rawAfterFollowUp!.refreshToken!)).toBe(true);

    const finalDecoded = await readConnectorCredentials(
      db,
      { organizationId: orgId, kind: 'gmail' },
      { keys: [key1] },
    );
    expect(finalDecoded?.accessToken).toBe('ya29.concurrent-fresh-token');
    expect(finalDecoded?.refreshToken).toBe('1//gmail-rt');
  });

  it('re-encrypts rows on retired keys under --reencrypt while leaving active-key rows untouched', async () => {
    const oldGmailAccess = encryptCredential(
      'ya29.rotate-gmail-access',
      { organizationId: orgId, kind: 'gmail', column: 'access_token' },
      [key1],
    );
    const oldGmailRefresh = encryptCredential(
      '1//rotate-gmail-refresh',
      { organizationId: orgId, kind: 'gmail', column: 'refresh_token' },
      [key1],
    );
    const alreadyCurrentSlack = encryptCredential(
      'xoxb-already-on-k2',
      { organizationId: orgId, kind: 'slack', column: 'access_token' },
      [key2],
    );

    await db.insert(connector).values([
      {
        id: 'cnx-gmail-k1',
        organizationId: orgId,
        kind: 'gmail',
        state: 'connected',
        accessToken: oldGmailAccess,
        refreshToken: oldGmailRefresh,
      },
      {
        id: 'cnx-slack-k2',
        organizationId: orgId,
        kind: 'slack',
        state: 'connected',
        accessToken: alreadyCurrentSlack,
      },
    ]);

    const rotatedRing = [key2, key1];

    // Dry-run --reencrypt identifies only the k1 row.
    const dryRotate = await runCredentialBackfill(db, {
      apply: false,
      reencrypt: true,
      keys: rotatedRing,
    });
    expect(dryRotate).toMatchObject({
      activeKeyId: 'k2',
      connectorsScanned: 2,
      connectorsEligible: 1,
      connectorsUpdated: 0,
      connectorsAlreadyCurrent: 1,
      accessTokensEligible: 1,
      refreshTokensEligible: 1,
    });

    // Apply --reencrypt rewrites k1 -> k2 and leaves k2 untouched.
    const applyRotate = await runCredentialBackfill(db, {
      apply: true,
      reencrypt: true,
      keys: rotatedRing,
    });
    expect(applyRotate).toMatchObject({
      activeKeyId: 'k2',
      connectorsScanned: 2,
      connectorsEligible: 1,
      connectorsUpdated: 1,
      connectorsAlreadyCurrent: 1,
      accessTokensUpdated: 1,
      refreshTokensUpdated: 1,
    });

    const [gmailAfterRotate] = await db
      .select({ accessToken: connector.accessToken, refreshToken: connector.refreshToken })
      .from(connector)
      .where(eq(connector.id, 'cnx-gmail-k1'));
    expect(getEncryptedCredentialKeyId(gmailAfterRotate!.accessToken!)).toBe('k2');
    expect(getEncryptedCredentialKeyId(gmailAfterRotate!.refreshToken!)).toBe('k2');

    const [slackAfterRotate] = await db
      .select({ accessToken: connector.accessToken })
      .from(connector)
      .where(eq(connector.id, 'cnx-slack-k2'));
    expect(slackAfterRotate?.accessToken).toBe(alreadyCurrentSlack);

    // Retired key1 can now be dropped: every row decrypts with [key2] alone.
    const gmailWithK2Only = await readConnectorCredentials(
      db,
      { organizationId: orgId, kind: 'gmail' },
      { keys: [key2] },
    );
    expect(gmailWithK2Only?.accessToken).toBe('ya29.rotate-gmail-access');
    expect(gmailWithK2Only?.refreshToken).toBe('1//rotate-gmail-refresh');

    const slackWithK2Only = await readConnectorCredentials(
      db,
      { organizationId: orgId, kind: 'slack' },
      { keys: [key2] },
    );
    expect(slackWithK2Only?.accessToken).toBe('xoxb-already-on-k2');

    // Second --reencrypt --apply is a no-op.
    const secondRotate = await runCredentialBackfill(db, {
      apply: true,
      reencrypt: true,
      keys: [key2],
    });
    expect(secondRotate).toMatchObject({
      connectorsEligible: 0,
      connectorsUpdated: 0,
      connectorsAlreadyCurrent: 2,
    });
  });
});
