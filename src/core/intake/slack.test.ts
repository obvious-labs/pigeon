import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { verifySlackRequest, verifySlackSignature } from './slack';

const SECRET = 'test-signing-secret';
const BODY = JSON.stringify({ type: 'url_verification', challenge: 'q9xT1' });

/** Slack's signing headers for a body, as the Events API computes them. */
function signedHeaders(
  secret: string,
  body: string,
  timestampSeconds = Math.floor(Date.now() / 1000),
) {
  const signature = createHmac('sha256', secret)
    .update(`v0:${timestampSeconds}:${body}`)
    .digest('hex');
  return new Headers({
    'x-slack-signature': `v0=${signature}`,
    'x-slack-request-timestamp': String(timestampSeconds),
  });
}

describe('verifySlackSignature', () => {
  it('accepts a fresh valid signature', () => {
    expect(verifySlackSignature(SECRET, signedHeaders(SECRET, BODY), BODY)).toBe(true);
  });

  it('rejects a signature computed over different bytes', () => {
    expect(verifySlackSignature(SECRET, signedHeaders(SECRET, BODY), '{"tampered":true}')).toBe(
      false,
    );
  });

  it('rejects a stale timestamp outside Slack’s replay window', () => {
    const old = Math.floor(Date.now() / 1000) - 601;
    expect(verifySlackSignature(SECRET, signedHeaders(SECRET, BODY, old), BODY)).toBe(false);
  });

  it('rejects requests without Slack signature headers', () => {
    expect(verifySlackSignature(SECRET, new Headers(), BODY)).toBe(false);
  });

  it('rejects the nonstandard x-slack-timestamp header Slack never sends (T15 regression)', () => {
    const timestampSeconds = Math.floor(Date.now() / 1000);
    const signature = createHmac('sha256', SECRET)
      .update(`v0:${timestampSeconds}:${BODY}`)
      .digest('hex');
    expect(
      verifySlackSignature(
        SECRET,
        new Headers({
          'x-slack-signature': `v0=${signature}`,
          'x-slack-timestamp': String(timestampSeconds),
        }),
        BODY,
      ),
    ).toBe(false);
  });
});

describe('verifySlackRequest', () => {
  it('accepts a signed, verified event', () => {
    expect(
      verifySlackRequest(
        { appEnv: 'production', slackSigningSecret: SECRET },
        signedHeaders(SECRET, BODY),
        BODY,
      ),
    ).toEqual({ ok: true });
  });

  it('refuses an unverifiable signature with 401', () => {
    const outcome = verifySlackRequest(
      { appEnv: 'production', slackSigningSecret: SECRET },
      signedHeaders('wrong-secret', BODY),
      BODY,
    );
    expect(outcome).toEqual({ ok: false, status: 401, error: 'bad signature' });
  });

  it('fails closed without a signing secret in every deployed environment', () => {
    for (const appEnv of ['production', 'preview', 'ci'] as const) {
      const outcome = verifySlackRequest({ appEnv }, new Headers(), BODY);
      expect(outcome).toEqual({
        ok: false,
        status: 503,
        error: 'Slack signing secret is not configured',
      });
    }
  });

  it('keeps the unsigned path open only in the local sandbox', () => {
    expect(verifySlackRequest({ appEnv: 'sandbox' }, new Headers(), BODY)).toEqual({ ok: true });
  });
});
