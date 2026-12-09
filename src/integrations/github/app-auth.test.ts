import { createVerify, generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { appJwt } from './app-auth';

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
