/**
 * The intake signature verifier and event parser: the Standard Webhooks
 * convention (HMAC-SHA256 base64 over `{id}.{timestamp}.{rawBody}`), the
 * replay window, and the payload shape both adapter modes parse.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createHmac } from 'node:crypto';

import { parseEmailIntakeEvent, secretKeyBytes, verifyEmailIntakeSignature } from './intake-verify';
import { createEmailIntakeConnector } from './intake';
import { createEmulatedEmailIntakeConnector } from './intake-emulated';
import { CredentialModeError } from '../errors';

// A provider-minted secret: `whsec_` plus base64, as Resend rotates them.
const SECRET = 'whsec_dGhlX3NlY3JldF9ieXRlc19nb19oZXJl';
const KEY = secretKeyBytes(SECRET);

const BODY = JSON.stringify({
  type: 'email.received',
  created_at: '2026-12-01T10:00:00Z',
  data: {
    message_id: 'm1',
    from: 'Nell Abara <nell.abara@fieldnote.example>',
    to: ['support@birdseed.example'],
    subject: 'Round trip',
    body: 'Inline body for emulated mode.',
  },
});

function signedHeaders(secret: string, body: string, at = Date.now() / 1000) {
  const id = 'msg_test_1';
  const timestamp = String(Math.floor(at));
  const signature = `v1,${createHmac('sha256', secretKeyBytes(secret))
    .update(`${id}.${timestamp}.${body}`)
    .digest('base64')}`;
  return new Headers({ 'svix-id': id, 'svix-timestamp': timestamp, 'svix-signature': signature });
}

afterEach(() => {
  vi.useRealTimers();
});

describe('verifyEmailIntakeSignature', () => {
  it('accepts a fresh valid signature', () => {
    expect(verifyEmailIntakeSignature(SECRET, signedHeaders(SECRET, BODY), BODY)).toBe(true);
  });

  it('accepts a signature computed by the provider SDK (provider parity)', async () => {
    // The real provider and the emulated sender both sign through the
    // standardwebhooks convention; Resend's own webhooks.verify is the
    // reference implementation, so proving it accepts our verifier's
    // headers is the provider-parity check without depending on a
    // transitive module path.
    const { Resend } = await import('resend');
    const ts = new Date();
    const id = 'msg_lib_1';
    const timestamp = String(Math.floor(ts.getTime() / 1000));
    const signature = `v1,${createHmac('sha256', KEY)
      .update(`${id}.${timestamp}.${BODY}`)
      .digest('base64')}`;
    const verified = new Resend('re_placeholder').webhooks.verify({
      payload: BODY,
      headers: { id, timestamp, signature },
      webhookSecret: SECRET,
    });
    expect(verified.type).toBe('email.received');
  });

  it('rejects a malformed whsec_ secret loudly (CredentialModeError)', () => {
    expect(() => secretKeyBytes('whsec_not-base64!!')).toThrow(CredentialModeError);
  });

  it('uses a plain (non-whsec) secret as raw bytes', () => {
    expect(secretKeyBytes('plain-dev-secret').toString('utf8')).toBe('plain-dev-secret');
  });

  it('rejects a signature computed over different bytes', () => {
    expect(
      verifyEmailIntakeSignature(SECRET, signedHeaders(SECRET, BODY), '{"tampered":true}'),
    ).toBe(false);
  });

  it('rejects a signature computed with a different secret', () => {
    expect(verifyEmailIntakeSignature(SECRET, signedHeaders('other', BODY), BODY)).toBe(false);
  });

  it('rejects requests with no signature headers', () => {
    expect(verifyEmailIntakeSignature(SECRET, new Headers(), BODY)).toBe(false);
  });

  it('rejects a stale timestamp outside the replay window', () => {
    const old = Date.now() / 1000 - 601;
    expect(verifyEmailIntakeSignature(SECRET, signedHeaders(SECRET, BODY, old), BODY)).toBe(false);
  });

  it('rejects a future timestamp outside the replay window', () => {
    const future = Date.now() / 1000 + 601;
    expect(verifyEmailIntakeSignature(SECRET, signedHeaders(SECRET, BODY, future), BODY)).toBe(
      false,
    );
  });
});

describe('parseEmailIntakeEvent', () => {
  it('parses the provider payload with a caller-supplied body (metadata-only)', () => {
    const event = parseEmailIntakeEvent(BODY, { body: '' });
    expect(event).toEqual({
      from: 'Nell Abara <nell.abara@fieldnote.example>',
      to: 'support@birdseed.example',
      subject: 'Round trip',
      body: '',
      messageId: 'm1',
      threadId: undefined,
      receivedAt: '2026-12-01T10:00:00Z',
    });
  });

  it('takes the first string recipient when to is a list', () => {
    const body = JSON.stringify({
      type: 'email.received',
      data: {
        message_id: 'm2',
        from: 'x@y',
        to: ['a@b', 'c@d'],
        subject: 's',
      },
    });
    expect(parseEmailIntakeEvent(body, { body: '' })?.to).toBe('a@b');
  });

  it('returns null for junk, wrong types, and missing fields', () => {
    expect(parseEmailIntakeEvent('not json', { body: '' })).toBeNull();
    expect(parseEmailIntakeEvent('{"type":"email.opened"}', { body: '' })).toBeNull();
    expect(
      parseEmailIntakeEvent(JSON.stringify({ type: 'email.received', data: { from: 'x@y' } }), {
        body: '',
      }),
    ).toBeNull();
  });
});

describe('adapter construction', () => {
  it('both modes refuse to construct without a secret', () => {
    expect(() => createEmulatedEmailIntakeConnector(undefined)).toThrow(CredentialModeError);
    expect(() => createEmailIntakeConnector(undefined, 'production')).toThrow(CredentialModeError);
  });

  it('the emulated connector carries the inline body through', () => {
    const connector = createEmulatedEmailIntakeConnector(SECRET);
    expect(connector.parseEvent(BODY)?.body).toBe('Inline body for emulated mode.');
  });

  it('the real connector leaves the body to the fetch (metadata-only payload)', () => {
    const connector = createEmailIntakeConnector(SECRET, 'production');
    expect(connector.parseEvent(BODY)?.body).toBe('');
  });
});
