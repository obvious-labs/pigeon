/**
 * Single server-side seam for reading and writing connector credentials.
 *
 * Every connector (Gmail, Slack, Stripe, Notion, GitHub) reads and writes its
 * stored tokens through this module. Reads require valid `pgn1.` AES-256-GCM
 * ciphertexts and fail closed on any unprefixed or invalid value; writes
 * encrypt tokens before persistence. Decryption failures transition the
 * affected connector to `needs_attention` and log only non-secret context.
 */
import type { ConnectorKind } from '@/core/shared/enums';
import {
  getConnectorCredentials,
  listConnectedSlackCredentials,
  overwriteConnectorAccessToken,
  updateConnectorAccessToken,
  upsertConnectedConnector,
  upsertConnector,
  type ConnectorConnectionValues,
  type ConnectorCredentialRow,
} from '@/data-access/connector-credentials';
import { markConnectorNeedsAttention } from '@/data-access/connectors';
import { recordSecurityEvent } from '@/data-access/security-events';
import { connectorEventDetail } from '@/core/security/events';
import type { AnyDb } from '@/data-access/types';
import { DEV_ONLY_CREDENTIAL_KEY, getEnv } from '@/env';
import {
  CredentialDecryptionError,
  decryptCredential,
  encryptCredential,
  type CredentialAadContext,
  type CredentialKeyEntry,
} from './crypto';

/**
 * Single write-mode switch for connector credentials.
 * Enabled once every deployed environment holds `CREDENTIAL_ENCRYPTION_KEYS`
 * and dual-reads `pgn1.` ciphertexts.
 */
export const ENCRYPT_ON_WRITE = true;

export interface DecryptedConnectorCredentials {
  readonly id: string;
  readonly organizationId: string;
  readonly kind: ConnectorKind;
  readonly state: string;
  readonly accessToken: string | undefined;
  readonly refreshToken: string | undefined;
  readonly accessTokenExpiresAt: Date | null;
}

export interface ConnectedSlackCredential {
  readonly id: string;
  readonly organizationId: string;
  readonly accessToken: string;
}

export interface CredentialOperationOptions {
  /** Override the key ring (used by tests and rotation helpers). */
  keys?: readonly CredentialKeyEntry[];
}

export interface ReadCredentialOptions extends CredentialOperationOptions {
  /**
   * When true, rethrow `CredentialDecryptionError` after marking the connector
   * `needs_attention` and logging. Defaults to false (graceful degradation to
   * `undefined`).
   */
  throwOnDecryptionError?: boolean;
}

function resolveKeys(keys?: readonly CredentialKeyEntry[]): readonly CredentialKeyEntry[] {
  if (keys !== undefined) return keys;
  const env = getEnv();
  if (env.credentialEncryptionKeys !== undefined && env.credentialEncryptionKeys.length > 0) {
    return env.credentialEncryptionKeys;
  }
  if (env.appEnv === 'preview' || env.appEnv === 'production') {
    throw new Error('CREDENTIAL_ENCRYPTION_KEYS is required in deployed environments');
  }
  return [DEV_ONLY_CREDENTIAL_KEY];
}

function decodeStoredValue(
  raw: string | null,
  aad: CredentialAadContext,
  keys?: readonly CredentialKeyEntry[],
): string | undefined {
  if (raw === null) return undefined;
  return decryptCredential(raw, aad, resolveKeys(keys));
}

function encodeForStorage(
  plaintext: string | null | undefined,
  aad: CredentialAadContext,
  keys?: readonly CredentialKeyEntry[],
): string | null | undefined {
  if (plaintext === null || plaintext === undefined) return plaintext;
  if (!ENCRYPT_ON_WRITE) return plaintext;
  return encryptCredential(plaintext, aad, resolveKeys(keys));
}

async function handleDecryptionFailure(db: AnyDb, error: CredentialDecryptionError): Promise<void> {
  console.error('connector credential decryption failed', {
    organizationId: error.organizationId,
    kind: error.kind,
    reason: error.reason,
  });
  await markConnectorNeedsAttention(db, error.organizationId, error.kind);
}

/**
 * Reads and decodes credentials for one connected workspace connector.
 * Returns `undefined` when the row is missing, not in `connected` state, or
 * fails decryption (after marking the connector `needs_attention` and logging
 * only `{ organizationId, kind, reason }`).
 */
export async function readConnectorCredentials(
  db: AnyDb,
  input: { organizationId: string; kind: ConnectorKind },
  options: ReadCredentialOptions = {},
): Promise<DecryptedConnectorCredentials | undefined> {
  const row = await getConnectorCredentials(db, input);
  if (!row || row.state !== 'connected') {
    return undefined;
  }
  try {
    const accessToken = decodeStoredValue(
      row.accessToken,
      { organizationId: row.organizationId, kind: row.kind, column: 'access_token' },
      options.keys,
    );
    const refreshToken = decodeStoredValue(
      row.refreshToken,
      { organizationId: row.organizationId, kind: row.kind, column: 'refresh_token' },
      options.keys,
    );
    return {
      id: row.id,
      organizationId: row.organizationId,
      kind: row.kind,
      state: row.state,
      accessToken,
      refreshToken,
      accessTokenExpiresAt: row.accessTokenExpiresAt,
    };
  } catch (error) {
    if (error instanceof CredentialDecryptionError) {
      await handleDecryptionFailure(db, error);
      if (options.throwOnDecryptionError) throw error;
      return undefined;
    }
    throw error;
  }
}

/**
 * Overwrites the stored access-token value for one connector row with a
 * caller-supplied string, leaving expiry and sync bookkeeping untouched —
 * the credential fault switch's corruption write. Kept in the seam: it is
 * the one writer of deliberately undecryptable credential values.
 */
export async function corruptConnectorAccessToken(
  db: AnyDb,
  input: { organizationId: string; kind: ConnectorKind; corruptedValue: string },
): Promise<void> {
  await overwriteConnectorAccessToken(db, {
    organizationId: input.organizationId,
    kind: input.kind,
    accessToken: input.corruptedValue,
  });
}

/**
 * The raw stored row (ciphertext and state, undecrypted) for one
 * connector — the credential fault switch verifies its corruption took
 * through this, not through the data-access module directly.
 */
export async function readStoredConnectorCredential(
  db: AnyDb,
  input: { organizationId: string; kind: ConnectorKind },
): Promise<ConnectorCredentialRow | undefined> {
  return getConnectorCredentials(db, input);
}

/**
 * Convenience reader for connectors that only need their `accessToken`
 * (Slack, Stripe, Notion, GitHub). Enforces `state === 'connected'` and
 * centralizes decryption-failure degradation.
 */
export async function readConnectorAccessToken(
  db: AnyDb,
  input: { organizationId: string; kind: ConnectorKind },
  options: ReadCredentialOptions = {},
): Promise<string | undefined> {
  const credentials = await readConnectorCredentials(db, input, options);
  return credentials?.accessToken;
}

/**
 * Reads and decodes tokens for every connected Slack workspace so the
 * `member_joined_channel` handler can arbitrate channel ownership. A single
 * workspace's decryption failure marks that connector `needs_attention` and
 * is skipped without affecting sibling workspaces.
 */
export async function readConnectedSlackCredentials(
  db: AnyDb,
  options: CredentialOperationOptions = {},
): Promise<ConnectedSlackCredential[]> {
  const rows = await listConnectedSlackCredentials(db);
  const decoded: ConnectedSlackCredential[] = [];
  for (const row of rows) {
    if (row.accessToken === null) continue;
    try {
      const accessToken = decodeStoredValue(
        row.accessToken,
        { organizationId: row.organizationId, kind: 'slack', column: 'access_token' },
        options.keys,
      );
      if (accessToken) {
        decoded.push({
          id: row.id,
          organizationId: row.organizationId,
          accessToken,
        });
      }
    } catch (error) {
      if (error instanceof CredentialDecryptionError) {
        await handleDecryptionFailure(db, error);
        continue;
      }
      throw error;
    }
  }
  return decoded;
}

/**
 * Writes a connected connector row through the credential seam, encoding
 * tokens according to `ENCRYPT_ON_WRITE` and overwriting `accessToken`,
 * `refreshToken`, and `accessTokenExpiresAt` on insert and reconnect.
 */
export async function saveConnectedConnector(
  db: AnyDb,
  organizationId: string,
  kind: ConnectorKind,
  values: ConnectorConnectionValues,
  options: CredentialOperationOptions = {},
): Promise<void> {
  const accessToken =
    encodeForStorage(
      values.accessToken ?? null,
      { organizationId, kind, column: 'access_token' },
      options.keys,
    ) ?? null;
  const refreshToken =
    encodeForStorage(
      values.refreshToken ?? null,
      { organizationId, kind, column: 'refresh_token' },
      options.keys,
    ) ?? null;
  // The connected row and its security log line (issue #331) commit
  // together: a connection that fails to record never lands. Every
  // connect flow funnels through this one writer, so one site records
  // for all of them.
  await db.transaction(async (tx) => {
    await upsertConnectedConnector(tx, organizationId, kind, {
      ...values,
      accessToken,
      refreshToken,
      accessTokenExpiresAt: values.accessTokenExpiresAt ?? null,
    });
    await recordSecurityEvent(tx, {
      organizationId,
      action: 'connector_connected',
      detail: connectorEventDetail(kind, 'connected'),
      actorUserId: values.connectedById ?? null,
    });
  });
}

/**
 * Writes a connector row for OAuth consent flows (Gmail) through the
 * credential seam. Passing `refreshToken: undefined` preserves an existing
 * refresh token on re-consent; passing `null` clears it explicitly.
 */
export async function saveConnectorCredentials(
  db: AnyDb,
  input: {
    organizationId: string;
    kind: ConnectorKind;
    state: string;
    scopes?: string | null;
    externalAccount?: string | null;
    accessToken?: string | null;
    refreshToken?: string | null;
    accessTokenExpiresAt?: Date | null;
  },
  options: CredentialOperationOptions = {},
): Promise<void> {
  const accessToken = encodeForStorage(
    input.accessToken,
    { organizationId: input.organizationId, kind: input.kind, column: 'access_token' },
    options.keys,
  );
  const refreshToken = encodeForStorage(
    input.refreshToken,
    { organizationId: input.organizationId, kind: input.kind, column: 'refresh_token' },
    options.keys,
  );
  await upsertConnector(db, {
    ...input,
    accessToken,
    refreshToken,
  });
}

/**
 * Writes a refreshed short-lived access token and its expiry through the
 * credential seam without disturbing the stored refresh token.
 */
export async function saveRefreshedAccessToken(
  db: AnyDb,
  input: {
    organizationId: string;
    kind: ConnectorKind;
    accessToken: string;
    accessTokenExpiresAt: Date;
  },
  options: CredentialOperationOptions = {},
): Promise<void> {
  const encoded = encodeForStorage(
    input.accessToken,
    { organizationId: input.organizationId, kind: input.kind, column: 'access_token' },
    options.keys,
  );
  await updateConnectorAccessToken(db, {
    organizationId: input.organizationId,
    kind: input.kind,
    accessToken: encoded ?? input.accessToken,
    accessTokenExpiresAt: input.accessTokenExpiresAt,
  });
}
