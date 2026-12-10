import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import {
  CREDENTIAL_CIPHER_VERSION,
  CredentialDecryptionError,
  decryptCredential,
  encryptCredential,
  getEncryptedCredentialKeyId,
  isEncryptedCredential,
  type CredentialAadContext,
  type CredentialKeyEntry,
} from './crypto';

const KEY_1: CredentialKeyEntry = {
  id: '1',
  key: Buffer.from('0123456789abcdef0123456789abcdef', 'utf8'),
};

const KEY_2: CredentialKeyEntry = {
  id: '2',
  key: Buffer.from('fedcba9876543210fedcba9876543210', 'utf8'),
};

const AAD: CredentialAadContext = {
  organizationId: 'org_acme_123',
  kind: 'gmail',
  column: 'refresh_token',
};

function flipOneByte(base64UrlSegment: string): string {
  const bytes = Buffer.from(base64UrlSegment, 'base64url');
  bytes[0] = (bytes[0] ?? 0) ^ 0xff;
  return bytes.toString('base64url');
}

describe('connector credential crypto (AES-256-GCM)', () => {
  it('round-trips a credential and uses the versioned unpadded base64url format', () => {
    const secret = '1//0gExampleRefreshTokenValue-with-symbols_123';
    const encrypted = encryptCredential(secret, AAD, [KEY_1]);

    expect(isEncryptedCredential(encrypted)).toBe(true);
    expect(encrypted).not.toContain(secret);
    expect(encrypted).not.toContain('=');

    const parts = encrypted.split('.');
    expect(parts).toHaveLength(5);
    expect(parts[0]).toBe(CREDENTIAL_CIPHER_VERSION);
    expect(parts[1]).toBe('1');
    expect(Buffer.from(parts[2]!, 'base64url')).toHaveLength(12);
    expect(Buffer.from(parts[4]!, 'base64url')).toHaveLength(16);

    expect(decryptCredential(encrypted, AAD, [KEY_1])).toBe(secret);
  });

  it('produces a distinct IV and ciphertext for every encryption of the same plaintext', () => {
    const secret = 'xoxb-repeated-token-value';
    const first = encryptCredential(secret, AAD, [KEY_1]);
    const second = encryptCredential(secret, AAD, [KEY_1]);

    expect(first).not.toBe(second);
    expect(first.split('.')[2]).not.toBe(second.split('.')[2]);
    expect(first.split('.')[3]).not.toBe(second.split('.')[3]);
    expect(decryptCredential(first, AAD, [KEY_1])).toBe(secret);
    expect(decryptCredential(second, AAD, [KEY_1])).toBe(secret);
  });

  it('encrypts with the first key in the ring and decrypts values encrypted under older keys', () => {
    const secret = 'ya29.rotation-test-token';
    const encryptedWithKey1 = encryptCredential(secret, AAD, [KEY_1]);

    // Rotate: key 2 becomes active (first), key 1 stays in the ring for reads.
    const rotatedRing = [KEY_2, KEY_1];
    expect(decryptCredential(encryptedWithKey1, AAD, rotatedRing)).toBe(secret);

    const encryptedWithKey2 = encryptCredential(secret, AAD, rotatedRing);
    expect(encryptedWithKey2.split('.')[1]).toBe('2');
    expect(decryptCredential(encryptedWithKey2, AAD, rotatedRing)).toBe(secret);
  });

  it('fails decryption when a byte in the iv, ciphertext, or auth tag is tampered with', () => {
    const secret = 'rk_test_tamper_check_secret';
    const encrypted = encryptCredential(secret, AAD, [KEY_1]);
    const [version, keyId, iv, ciphertext, tag] = encrypted.split('.') as [
      string,
      string,
      string,
      string,
      string,
    ];

    const tamperedIv = [version, keyId, flipOneByte(iv), ciphertext, tag].join('.');
    const tamperedCiphertext = [version, keyId, iv, flipOneByte(ciphertext), tag].join('.');
    const tamperedTag = [version, keyId, iv, ciphertext, flipOneByte(tag)].join('.');

    for (const tampered of [tamperedIv, tamperedCiphertext, tamperedTag]) {
      let caught: unknown;
      try {
        decryptCredential(tampered, AAD, [KEY_1]);
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(CredentialDecryptionError);
      const error = caught as CredentialDecryptionError;
      expect(error.reason).toBe('authentication_failed');
      expect(error.organizationId).toBe(AAD.organizationId);
      expect(error.kind).toBe(AAD.kind);
      expect(error.column).toBe(AAD.column);
      expect(error.message).not.toContain(secret);
      expect(error.message).not.toContain(tampered);
      expect(error.message).not.toContain(KEY_1.key.toString('base64'));
    }
  });

  it('fails decryption when any AAD segment (organizationId, kind, or column) differs', () => {
    const secret = 'secret_notion_token_value';
    const encrypted = encryptCredential(secret, AAD, [KEY_1]);

    const wrongOrg: CredentialAadContext = { ...AAD, organizationId: 'org_other_999' };
    const wrongKind: CredentialAadContext = { ...AAD, kind: 'slack' };
    const wrongColumn: CredentialAadContext = { ...AAD, column: 'access_token' };

    for (const wrongAad of [wrongOrg, wrongKind, wrongColumn]) {
      let caught: unknown;
      try {
        decryptCredential(encrypted, wrongAad, [KEY_1]);
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(CredentialDecryptionError);
      const error = caught as CredentialDecryptionError;
      expect(error.reason).toBe('authentication_failed');
      expect(error.organizationId).toBe(wrongAad.organizationId);
      expect(error.kind).toBe(wrongAad.kind);
      expect(error.column).toBe(wrongAad.column);
      expect(error.message).not.toContain(secret);
      expect(error.message).not.toContain(encrypted);
    }
  });

  it('fails with unknown_key_id when the ciphertext key ID is not in the ring', () => {
    const secret = 'secret_unknown_key_test';
    const encrypted = encryptCredential(secret, AAD, [KEY_1]);

    let caught: unknown;
    try {
      decryptCredential(encrypted, AAD, [KEY_2]);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(CredentialDecryptionError);
    const error = caught as CredentialDecryptionError;
    expect(error.reason).toBe('unknown_key_id');
    expect(error.message).not.toContain(secret);
    expect(error.message).not.toContain(encrypted);
  });

  it('fails with malformed_format or unsupported_version on invalid envelopes', () => {
    expect(() => decryptCredential('not-an-envelope', AAD, [KEY_1])).toThrow(
      CredentialDecryptionError,
    );

    const cases: Array<[string, CredentialDecryptionError['reason']]> = [
      ['pgn1.1.only.four', 'malformed_format'],
      ['pgn2.1.aaaa.bbbb.cccc', 'unsupported_version'],
      ['pgn1.1.shortiv.bbbb.shorttag', 'malformed_format'],
      [
        `pgn1.1.${randomBytes(12).toString('base64url')}.bad+char.${randomBytes(16).toString('base64url')}`,
        'malformed_format',
      ],
    ];

    for (const [value, expectedReason] of cases) {
      let caught: unknown;
      try {
        decryptCredential(value, AAD, [KEY_1]);
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(CredentialDecryptionError);
      expect((caught as CredentialDecryptionError).reason).toBe(expectedReason);
    }
  });

  it('detects encrypted credentials via isEncryptedCredential and extracts key IDs', () => {
    const encrypted = encryptCredential('token', AAD, [KEY_1]);
    expect(isEncryptedCredential(encrypted)).toBe(true);
    expect(getEncryptedCredentialKeyId(encrypted)).toBe('1');
    expect(isEncryptedCredential('xoxb-plain-token')).toBe(false);
    expect(getEncryptedCredentialKeyId('xoxb-plain-token')).toBeUndefined();
    expect(isEncryptedCredential('pgn1')).toBe(false);
    expect(getEncryptedCredentialKeyId('pgn1.1.too-few')).toBeUndefined();
    expect(isEncryptedCredential('')).toBe(false);
  });

  it('rejects empty rings or wrong-length keys', () => {
    expect(() => encryptCredential('token', AAD, [])).toThrow(/At least one/);
    expect(() => encryptCredential('token', AAD, [{ id: 'bad', key: Buffer.alloc(16) }])).toThrow(
      /32 bytes/,
    );

    const encrypted = encryptCredential('token', AAD, [KEY_1]);
    let caught: unknown;
    try {
      decryptCredential(encrypted, AAD, [{ id: '1', key: Buffer.alloc(16) }]);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(CredentialDecryptionError);
    expect((caught as CredentialDecryptionError).reason).toBe('invalid_key');
  });
});
