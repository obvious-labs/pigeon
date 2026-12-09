import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { safeEqual, verifyTimestampedHmac } from './signatures';

const SECRET = 'test-secret';
const NOW = 1_765_000_000;

/** The hex digest of the signed content, as a well-behaved sender computes it. */
function hexSignature(signedContent: string, secret = SECRET): string {
  return createHmac('sha256', secret).update(signedContent).digest('hex');
}

/** A same-length signature that is no longer the sender's. */
function tamperLastChar(signature: string): string {
  return signature.slice(0, -1) + (signature.endsWith('A') ? 'B' : 'A');
}

describe('safeEqual', () => {
  it('accepts equal strings', () => {
    expect(safeEqual('abc123', 'abc123')).toBe(true);
  });

  it('refuses different strings of the same length', () => {
    expect(safeEqual('abc123', 'abc124')).toBe(false);
  });

  it('refuses different lengths without comparing', () => {
    expect(safeEqual('abc', 'abcd')).toBe(false);
  });

  it('compares buffers byte for byte', () => {
    const a = Buffer.from([1, 2, 3]);
    expect(safeEqual(a, Buffer.from([1, 2, 3]))).toBe(true);
    expect(safeEqual(a, Buffer.from([1, 2, 4]))).toBe(false);
  });
});

describe('verifyTimestampedHmac', () => {
  const base = {
    secret: SECRET,
    signedContent: 'v0:1765000000:{"event":"x"}',
    encoding: 'hex' as const,
    timestamp: NOW,
    maxAgeSeconds: 300,
    now: NOW,
  };

  it('accepts a fresh valid signature', () => {
    const provided = hexSignature(base.signedContent);
    expect(verifyTimestampedHmac({ ...base, providedSignature: provided })).toBe(true);
  });

  it('refuses a signature computed over different bytes', () => {
    const provided = hexSignature(base.signedContent);
    expect(
      verifyTimestampedHmac({
        ...base,
        signedContent: 'v0:1765000000:{"event":"y"}',
        providedSignature: provided,
      }),
    ).toBe(false);
  });

  it('refuses a signature made with the wrong key', () => {
    expect(
      verifyTimestampedHmac({
        ...base,
        providedSignature: hexSignature(base.signedContent, 'other-key'),
      }),
    ).toBe(false);
  });

  it('refuses a stale timestamp outside the replay window', () => {
    const provided = hexSignature(base.signedContent);
    expect(
      verifyTimestampedHmac({ ...base, timestamp: NOW - 301, providedSignature: provided }),
    ).toBe(false);
  });

  it('refuses a timestamp too far in the future', () => {
    const provided = hexSignature(base.signedContent);
    expect(
      verifyTimestampedHmac({ ...base, timestamp: NOW + 301, providedSignature: provided }),
    ).toBe(false);
  });

  it('refuses an unsigned request', () => {
    expect(verifyTimestampedHmac({ ...base, providedSignature: undefined })).toBe(false);
    expect(verifyTimestampedHmac({ ...base, providedSignature: '' })).toBe(false);
  });

  it('refuses a malformed (non-numeric) timestamp', () => {
    const provided = hexSignature(base.signedContent);
    expect(
      verifyTimestampedHmac({
        ...base,
        timestamp: Number('not-a-number'),
        providedSignature: provided,
      }),
    ).toBe(false);
  });

  it('refuses a truncated signature instead of comparing short bytes', () => {
    const provided = hexSignature(base.signedContent).slice(0, 32);
    expect(verifyTimestampedHmac({ ...base, providedSignature: provided })).toBe(false);
  });

  it('verifies a base64 digest when the provider sends one', () => {
    const signedContent = 'msg-id.1765000000.body';
    const provided = createHmac('sha256', SECRET).update(signedContent).digest('base64');
    expect(
      verifyTimestampedHmac({
        ...base,
        signedContent,
        encoding: 'base64',
        providedSignature: provided,
      }),
    ).toBe(true);
    expect(
      verifyTimestampedHmac({
        ...base,
        signedContent,
        encoding: 'base64',
        providedSignature: tamperLastChar(provided),
      }),
    ).toBe(false);
  });

  it('takes the key as raw bytes', () => {
    const key = Buffer.from('decoded-whsec-key', 'utf8');
    const provided = createHmac('sha256', key).update(base.signedContent).digest('hex');
    expect(verifyTimestampedHmac({ ...base, secret: key, providedSignature: provided })).toBe(true);
  });
});
