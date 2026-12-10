import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

import type { ConnectorKind } from '@/core/shared/enums';

/** Current version prefix for encrypted connector credential strings. */
export const CREDENTIAL_CIPHER_VERSION = 'pgn1';

const AES_256_GCM_ALGORITHM = 'aes-256-gcm';
const KEY_BYTES = 32;
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const BASE64URL_RE = /^[A-Za-z0-9_-]*$/;
const KEY_ID_RE = /^[A-Za-z0-9_-]+$/;

export type CredentialColumn = 'access_token' | 'refresh_token';

export interface CredentialAadContext {
  readonly organizationId: string;
  readonly kind: ConnectorKind;
  readonly column: CredentialColumn;
}

export interface CredentialKeyEntry {
  readonly id: string;
  readonly key: Buffer;
}

export type CredentialDecryptionFailureReason =
  | 'malformed_format'
  | 'unsupported_version'
  | 'unknown_key_id'
  | 'invalid_key'
  | 'authentication_failed';

/**
 * Typed decryption failure for stored connector credentials.
 * Carries only non-secret context (organizationId, kind, column, reason) —
 * never key material, plaintext, or ciphertext.
 */
export class CredentialDecryptionError extends Error {
  readonly organizationId: string;
  readonly kind: ConnectorKind;
  readonly column: CredentialColumn;
  readonly reason: CredentialDecryptionFailureReason;

  constructor(params: {
    organizationId: string;
    kind: ConnectorKind;
    column: CredentialColumn;
    reason: CredentialDecryptionFailureReason;
  }) {
    super(
      `Failed to decrypt connector credential (${params.organizationId}/${params.kind}/${params.column}): ${params.reason}`,
    );
    this.name = 'CredentialDecryptionError';
    this.organizationId = params.organizationId;
    this.kind = params.kind;
    this.column = params.column;
    this.reason = params.reason;
  }
}

function buildAad(context: CredentialAadContext): Buffer {
  return Buffer.from(`${context.organizationId}:${context.kind}:${context.column}`, 'utf8');
}

function decodeBase64UrlStrict(value: string, expectedBytes?: number): Buffer | undefined {
  if (!BASE64URL_RE.test(value)) return undefined;
  const decoded = Buffer.from(value, 'base64url');
  if (decoded.toString('base64url') !== value) return undefined;
  if (expectedBytes !== undefined && decoded.length !== expectedBytes) return undefined;
  return decoded;
}

/**
 * Returns true when a stored credential string carries the encrypted format
 * prefix (`pgn1.`). Does not validate key availability or authentication.
 */
export function isEncryptedCredential(value: string): boolean {
  return value.startsWith(`${CREDENTIAL_CIPHER_VERSION}.`);
}

/**
 * Extracts the `<keyId>` segment from a well-formed `pgn1.<keyId>...` envelope,
 * or returns `undefined` if the value is not a `pgn1` ciphertext.
 */
export function getEncryptedCredentialKeyId(value: string): string | undefined {
  if (!isEncryptedCredential(value)) return undefined;
  const parts = value.split('.');
  if (parts.length !== 5) return undefined;
  const keyId = parts[1];
  if (keyId === undefined || !KEY_ID_RE.test(keyId)) return undefined;
  return keyId;
}

/**
 * Encrypts a connector credential with AES-256-GCM using the first (active)
 * key in `keys`, a fresh 12-byte random IV, and AAD bound to
 * `${organizationId}:${kind}:${column}`.
 *
 * Output format: `pgn1.<keyId>.<iv>.<ciphertext>.<tag>` (unpadded base64url).
 */
export function encryptCredential(
  plaintext: string,
  aad: CredentialAadContext,
  keys: readonly CredentialKeyEntry[],
): string {
  const activeKey = keys[0];
  if (activeKey === undefined) {
    throw new Error('At least one credential encryption key is required');
  }
  if (!KEY_ID_RE.test(activeKey.id)) {
    throw new Error(`Invalid credential encryption key ID "${activeKey.id}"`);
  }
  if (activeKey.key.length !== KEY_BYTES) {
    throw new Error(
      `Credential encryption key "${activeKey.id}" must be exactly ${KEY_BYTES} bytes`,
    );
  }

  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(AES_256_GCM_ALGORITHM, activeKey.key, iv, {
    authTagLength: AUTH_TAG_BYTES,
  });
  cipher.setAAD(buildAad(aad));

  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return [
    CREDENTIAL_CIPHER_VERSION,
    activeKey.id,
    iv.toString('base64url'),
    ciphertext.toString('base64url'),
    tag.toString('base64url'),
  ].join('.');
}

/**
 * Decrypts a stored `pgn1.<keyId>.<iv>.<ciphertext>.<tag>` value using any
 * matching key in `keys` and verifying the AAD bound to
 * `${organizationId}:${kind}:${column}`.
 *
 * Throws `CredentialDecryptionError` on any format, key-lookup, or
 * authentication failure without exposing secret material.
 */
export function decryptCredential(
  encoded: string,
  aad: CredentialAadContext,
  keys: readonly CredentialKeyEntry[],
): string {
  const parts = encoded.split('.');
  if (parts.length !== 5) {
    throw new CredentialDecryptionError({ ...aad, reason: 'malformed_format' });
  }

  const [version, keyId, ivPart, ciphertextPart, tagPart] = parts as [
    string,
    string,
    string,
    string,
    string,
  ];

  if (version !== CREDENTIAL_CIPHER_VERSION) {
    throw new CredentialDecryptionError({ ...aad, reason: 'unsupported_version' });
  }
  if (!KEY_ID_RE.test(keyId)) {
    throw new CredentialDecryptionError({ ...aad, reason: 'malformed_format' });
  }

  const keyEntry = keys.find((entry) => entry.id === keyId);
  if (keyEntry === undefined) {
    throw new CredentialDecryptionError({ ...aad, reason: 'unknown_key_id' });
  }
  if (keyEntry.key.length !== KEY_BYTES) {
    throw new CredentialDecryptionError({ ...aad, reason: 'invalid_key' });
  }

  const iv = decodeBase64UrlStrict(ivPart, IV_BYTES);
  const ciphertext = decodeBase64UrlStrict(ciphertextPart);
  const tag = decodeBase64UrlStrict(tagPart, AUTH_TAG_BYTES);
  if (iv === undefined || ciphertext === undefined || tag === undefined) {
    throw new CredentialDecryptionError({ ...aad, reason: 'malformed_format' });
  }

  try {
    const decipher = createDecipheriv(AES_256_GCM_ALGORITHM, keyEntry.key, iv, {
      authTagLength: AUTH_TAG_BYTES,
    });
    decipher.setAAD(buildAad(aad));
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return plaintext.toString('utf8');
  } catch {
    throw new CredentialDecryptionError({ ...aad, reason: 'authentication_failed' });
  }
}
