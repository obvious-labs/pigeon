/**
 * Connector credential encryption backfill and key-rotation CLI.
 *
 * Encrypts unprefixed `connector.access_token` and `connector.refresh_token`
 * values in place using AES-256-GCM (`pgn1.<keyId>...`), and clears unused
 * Google OAuth token columns on `account` rows. In `--reencrypt` mode, also
 * re-encrypts any `pgn1.` ciphertext whose `<keyId>` does not match the active
 * (first) key in `CREDENTIAL_ENCRYPTION_KEYS`.
 *
 * Safe by construction:
 * - Dry run by default; pass `--apply` to write.
 * - Requires an explicit `CREDENTIAL_ENCRYPTION_KEYS` environment variable and
 *   refuses to run with the development fallback key.
 * - Uses compare-and-set updates on `connector` rows so concurrent token
 *   refreshes are never overwritten.
 * - Prints counts only — never tokens, ciphertexts, or key material.
 *
 * Usage:
 *   DATABASE_URL=<url> CREDENTIAL_ENCRYPTION_KEYS="1:<b64>" pnpm tsx scripts/db/encrypt-credentials.ts
 *   DATABASE_URL=<url> CREDENTIAL_ENCRYPTION_KEYS="1:<b64>" pnpm tsx scripts/db/encrypt-credentials.ts --apply
 *   DATABASE_URL=<url> CREDENTIAL_ENCRYPTION_KEYS="2:<new>,1:<old>" pnpm tsx scripts/db/encrypt-credentials.ts --reencrypt --apply
 */
import { pathToFileURL } from 'node:url';
import { and, eq, isNotNull, isNull, or } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

import {
  decryptCredential,
  encryptCredential,
  getEncryptedCredentialKeyId,
  isEncryptedCredential,
  type CredentialAadContext,
  type CredentialKeyEntry,
} from '@/core/connectors/crypto';
import type { AnyDb } from '@/data-access/types';
import * as schema from '@/db/schema';
import { DEV_ONLY_CREDENTIAL_KEY, parseCredentialEncryptionKeys } from '@/env';

export interface CredentialBackfillCliOptions {
  readonly apply: boolean;
  readonly reencrypt: boolean;
}

export interface CredentialBackfillOptions extends CredentialBackfillCliOptions {
  readonly keys: readonly CredentialKeyEntry[];
  /** Optional test hook invoked immediately before each connector CAS update. */
  readonly beforeConnectorUpdate?: (connectorId: string) => Promise<void>;
}

export interface CredentialBackfillSummary {
  readonly apply: boolean;
  readonly reencrypt: boolean;
  readonly activeKeyId: string;
  readonly connectorsScanned: number;
  readonly connectorsEligible: number;
  readonly connectorsUpdated: number;
  readonly connectorsSkippedCas: number;
  readonly connectorsAlreadyCurrent: number;
  readonly accessTokensEligible: number;
  readonly accessTokensUpdated: number;
  readonly refreshTokensEligible: number;
  readonly refreshTokensUpdated: number;
  readonly googleAccountsEligible: number;
  readonly googleAccountsCleared: number;
}

export function parseCredentialBackfillArgs(argv: readonly string[]): CredentialBackfillCliOptions {
  return {
    apply: argv.includes('--apply'),
    reencrypt: argv.includes('--reencrypt'),
  };
}

/**
 * Parses `CREDENTIAL_ENCRYPTION_KEYS` directly from the environment and refuses
 * to proceed if the variable is missing, blank, or contains the development
 * fallback key.
 */
export function requireExplicitCredentialKeys(
  rawEnv: Record<string, string | undefined>,
): CredentialKeyEntry[] {
  const rawKeys = rawEnv.CREDENTIAL_ENCRYPTION_KEYS;
  if (rawKeys === undefined || rawKeys.trim() === '') {
    throw new Error(
      'CREDENTIAL_ENCRYPTION_KEYS must be explicitly set; refusing to run with the development fallback key.',
    );
  }
  const keys = parseCredentialEncryptionKeys(rawKeys);
  if (keys.some((entry) => entry.key.equals(DEV_ONLY_CREDENTIAL_KEY.key))) {
    throw new Error(
      'CREDENTIAL_ENCRYPTION_KEYS must not use the development fallback key for database encryption.',
    );
  }
  return keys;
}

function transformColumnValue(
  rawValue: string | null,
  aad: CredentialAadContext,
  keys: readonly CredentialKeyEntry[],
  activeKeyId: string,
  reencrypt: boolean,
): string | undefined {
  if (rawValue === null) return undefined;

  if (!isEncryptedCredential(rawValue)) {
    return encryptCredential(rawValue, aad, keys);
  }

  if (!reencrypt) return undefined;

  const currentKeyId = getEncryptedCredentialKeyId(rawValue);
  if (currentKeyId === activeKeyId) return undefined;

  const plaintext = decryptCredential(rawValue, aad, keys);
  return encryptCredential(plaintext, aad, keys);
}

/**
 * Runs the connector credential backfill (and optional key-rotation re-encrypt)
 * plus Google OAuth account token cleanup against the provided database handle.
 */
export async function runCredentialBackfill(
  db: AnyDb,
  options: CredentialBackfillOptions,
): Promise<CredentialBackfillSummary> {
  const activeKey = options.keys[0];
  if (activeKey === undefined) {
    throw new Error('At least one credential encryption key is required');
  }
  const activeKeyId = activeKey.id;

  const connectorRows = await db
    .select({
      id: schema.connector.id,
      organizationId: schema.connector.organizationId,
      kind: schema.connector.kind,
      accessToken: schema.connector.accessToken,
      refreshToken: schema.connector.refreshToken,
    })
    .from(schema.connector)
    .where(or(isNotNull(schema.connector.accessToken), isNotNull(schema.connector.refreshToken)));

  let connectorsEligible = 0;
  let connectorsUpdated = 0;
  let connectorsSkippedCas = 0;
  let connectorsAlreadyCurrent = 0;
  let accessTokensEligible = 0;
  let accessTokensUpdated = 0;
  let refreshTokensEligible = 0;
  let refreshTokensUpdated = 0;

  for (const row of connectorRows) {
    const nextAccessToken = transformColumnValue(
      row.accessToken,
      { organizationId: row.organizationId, kind: row.kind, column: 'access_token' },
      options.keys,
      activeKeyId,
      options.reencrypt,
    );
    const nextRefreshToken = transformColumnValue(
      row.refreshToken,
      { organizationId: row.organizationId, kind: row.kind, column: 'refresh_token' },
      options.keys,
      activeKeyId,
      options.reencrypt,
    );

    if (nextAccessToken === undefined && nextRefreshToken === undefined) {
      connectorsAlreadyCurrent += 1;
      continue;
    }

    connectorsEligible += 1;
    if (nextAccessToken !== undefined) accessTokensEligible += 1;
    if (nextRefreshToken !== undefined) refreshTokensEligible += 1;

    if (!options.apply) continue;

    if (options.beforeConnectorUpdate) {
      await options.beforeConnectorUpdate(row.id);
    }

    const accessGuard =
      row.accessToken === null
        ? isNull(schema.connector.accessToken)
        : eq(schema.connector.accessToken, row.accessToken);
    const refreshGuard =
      row.refreshToken === null
        ? isNull(schema.connector.refreshToken)
        : eq(schema.connector.refreshToken, row.refreshToken);

    const updated = await db
      .update(schema.connector)
      .set({
        ...(nextAccessToken !== undefined ? { accessToken: nextAccessToken } : {}),
        ...(nextRefreshToken !== undefined ? { refreshToken: nextRefreshToken } : {}),
      })
      .where(and(eq(schema.connector.id, row.id), accessGuard, refreshGuard))
      .returning();

    if (updated.length === 1) {
      connectorsUpdated += 1;
      if (nextAccessToken !== undefined) accessTokensUpdated += 1;
      if (nextRefreshToken !== undefined) refreshTokensUpdated += 1;
    } else {
      connectorsSkippedCas += 1;
    }
  }

  const googleAccountPredicate = and(
    eq(schema.account.providerId, 'google'),
    or(
      isNotNull(schema.account.accessToken),
      isNotNull(schema.account.refreshToken),
      isNotNull(schema.account.idToken),
      isNotNull(schema.account.accessTokenExpiresAt),
      isNotNull(schema.account.refreshTokenExpiresAt),
    ),
  );

  const eligibleAccounts = await db
    .select({ id: schema.account.id })
    .from(schema.account)
    .where(googleAccountPredicate);

  let googleAccountsCleared = 0;
  if (options.apply && eligibleAccounts.length > 0) {
    const cleared = await db
      .update(schema.account)
      .set({
        accessToken: null,
        refreshToken: null,
        idToken: null,
        accessTokenExpiresAt: null,
        refreshTokenExpiresAt: null,
      })
      .where(googleAccountPredicate)
      .returning();
    googleAccountsCleared = cleared.length;
  }

  return {
    apply: options.apply,
    reencrypt: options.reencrypt,
    activeKeyId,
    connectorsScanned: connectorRows.length,
    connectorsEligible,
    connectorsUpdated,
    connectorsSkippedCas,
    connectorsAlreadyCurrent,
    accessTokensEligible,
    accessTokensUpdated,
    refreshTokensEligible,
    refreshTokensUpdated,
    googleAccountsEligible: eligibleAccounts.length,
    googleAccountsCleared,
  };
}

/** Formats a counts-only report suitable for logs and audit records. */
export function formatCredentialBackfillSummary(summary: CredentialBackfillSummary): string {
  const mode = summary.reencrypt ? 'reencrypt' : 'backfill';
  const action = summary.apply ? 'apply' : 'dry-run';
  const lines = [
    `credential-encryption (${mode}, ${action}, activeKeyId=${summary.activeKeyId})`,
    `  connectors scanned: ${summary.connectorsScanned}`,
    `  connectors eligible: ${summary.connectorsEligible}`,
    `  connectors updated: ${summary.connectorsUpdated}`,
    `  connectors skipped (concurrent update): ${summary.connectorsSkippedCas}`,
    `  connectors already current: ${summary.connectorsAlreadyCurrent}`,
    `  access_token eligible/updated: ${summary.accessTokensEligible}/${summary.accessTokensUpdated}`,
    `  refresh_token eligible/updated: ${summary.refreshTokensEligible}/${summary.refreshTokensUpdated}`,
    `  google account rows eligible/cleared: ${summary.googleAccountsEligible}/${summary.googleAccountsCleared}`,
  ];
  if (!summary.apply) {
    lines.push('  dry run only; pass --apply to write changes');
  }
  return `${lines.join('\n')}\n`;
}

async function main(): Promise<void> {
  const cliOptions = parseCredentialBackfillArgs(process.argv.slice(2));
  const keys = requireExplicitCredentialKeys(process.env);
  const databaseUrl = process.env.DATABASE_URL;
  if (databaseUrl === undefined || databaseUrl.trim() === '') {
    throw new Error('DATABASE_URL must be set');
  }

  const raw = postgres(databaseUrl, { max: 1 });
  try {
    const db = drizzle(raw, { schema });
    const summary = await runCredentialBackfill(db, { ...cliOptions, keys });
    process.stdout.write(formatCredentialBackfillSummary(summary));
  } finally {
    await raw.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
