import { createVerify, generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { appJwt, normalizePem } from './app-auth';

/** A throwaway keypair: the JWT test proves the signature it made. */
const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});

describe('appJwt', () => {
  it('signs an RS256 token naming the app id, verifiable with the public key', () => {
    const now = Date.parse('2026-12-08T09:40:00Z');
    const token = appJwt('12345', privateKey, now);
    const [headerPart, payloadPart, signature] = token.split('.');
    const header = JSON.parse(Buffer.from(headerPart!, 'base64url').toString());
    const payload = JSON.parse(Buffer.from(payloadPart!, 'base64url').toString());
    expect(header).toEqual({ alg: 'RS256', typ: 'JWT' });
    expect(payload.iss).toBe('12345');
    expect(payload.exp - payload.iat).toBe(600);
    const verifier = createVerify('RSA-SHA256');
    verifier.update(`${headerPart}.${payloadPart}`);
    expect(verifier.verify(publicKey, Buffer.from(signature!, 'base64url'))).toBe(true);
  });

  it('normalizes a PEM handed through with escaped newlines', () => {
    const pem = privateKey.replaceAll('\n', '\\n');
    const token = appJwt('12345', pem);
    expect(token.split('.')).toHaveLength(3);
  });
});

describe('normalizePem (W-56: the flattened-secret fix)', () => {
  it('signs a flattened single-line PEM exactly like the formatted one', () => {
    // The production failure: the stored GITHUB_PRIVATE_KEY arrived as one
    // line, node:crypto refused it (ERR_OSSL_UNSUPPORTED), and the callback
    // finish landed on the github-failed card. A flattened key must sign the
    // same token as its properly wrapped self.
    const now = Date.parse('2026-12-09T20:00:00Z');
    const flattened = privateKey.replaceAll('\n', '');
    expect(flattened).not.toContain('\n');
    expect(appJwt('12345', flattened, now)).toBe(appJwt('12345', privateKey, now));
  });

  it('signs a space-collapsed PEM exactly like the formatted one', () => {
    const now = Date.parse('2026-12-09T20:00:00Z');
    const collapsed = privateKey.replaceAll('\n', ' ');
    expect(appJwt('12345', collapsed, now)).toBe(appJwt('12345', privateKey, now));
  });

  it('the token from a flattened PEM still verifies with the public key', () => {
    const token = appJwt('12345', privateKey.replaceAll('\n', ''));
    const [headerPart, payloadPart, signature] = token.split('.');
    const verifier = createVerify('RSA-SHA256');
    verifier.update(`${headerPart}.${payloadPart}`);
    expect(verifier.verify(publicKey, Buffer.from(signature!, 'base64url'))).toBe(true);
  });

  it('re-chunks the body at 64 characters with the original header/footer', () => {
    const normalized = normalizePem(privateKey.replaceAll('\n', ''));
    const lines = normalized.split('\n');
    expect(lines[0]).toBe('-----BEGIN RSA PRIVATE KEY-----');
    expect(lines[lines.length - 1]).toBe('-----END RSA PRIVATE KEY-----');
    const body = lines.slice(1, -1);
    for (const line of body.slice(0, -1)) expect(line).toHaveLength(64);
    // The final body line carries the remainder (at most 64 characters), and
    // the body is the flattened key's base64, byte for byte.
    expect(body[body.length - 1]!.length).toBeLessThanOrEqual(64);
    const originalBody = privateKey.replaceAll('\n', '').split('-----')[2];
    expect(body.join('')).toBe(originalBody);
  });

  it('fails loudly on a key that is not a PEM, never fakes success', () => {
    // OD-8: a broken credential must throw out of the signer (the callback
    // surfaces the honest github-failed card), not sign something quietly.
    expect(() => appJwt('12345', 'not-a-private-key')).toThrow();
    expect(() =>
      appJwt('12345', '-----BEGIN RSA PRIVATE KEY---------END RSA PRIVATE KEY-----'),
    ).toThrow();
  });
});
