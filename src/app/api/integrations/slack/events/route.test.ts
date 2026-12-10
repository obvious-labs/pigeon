import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createHmac } from 'node:crypto';

import { POST } from './route';
import { after } from 'next/server';
import { intakeSlackEvent } from '@/core/conversations/slack-intake';
import { getEnv } from '@/env';
import { verifySlackSignature } from '@/core/intake/slack';

vi.mock('next/server', () => ({ after: vi.fn() }));
vi.mock('@/core/conversations/slack-intake', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, intakeSlackEvent: vi.fn(actual.intakeSlackEvent as typeof intakeSlackEvent) };
});
vi.mock('@/core/flocks/service', () => ({ autoJoinFlock: vi.fn(), clusterHunches: vi.fn() }));
vi.mock('@/db', () => ({ getDb: vi.fn() }));
vi.mock('@/env', () => ({ getEnv: vi.fn() }));

const CHALLENGE_BODY = JSON.stringify({ type: 'url_verification', challenge: 'q9xT1' });

/** Slack's signing header for a body, as the Events API computes it. */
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

beforeEach(() => {
  vi.mocked(getEnv).mockReturnValue({
    appEnv: 'sandbox',
    slackSigningSecret: 'test-signing-secret',
  } as ReturnType<typeof getEnv>);
});

afterEach(() => {
  vi.mocked(getEnv).mockReset();
});

describe('verifySlackSignature', () => {
  const secret = 'test-signing-secret';

  it('accepts a fresh valid signature', () => {
    expect(
      verifySlackSignature(secret, signedHeaders(secret, CHALLENGE_BODY), CHALLENGE_BODY),
    ).toBe(true);
  });

  it('rejects a signature computed over different bytes', () => {
    expect(
      verifySlackSignature(secret, signedHeaders(secret, CHALLENGE_BODY), '{"tampered":true}'),
    ).toBe(false);
  });

  it('rejects a stale timestamp outside Slack\u2019s replay window', () => {
    const old = Math.floor(Date.now() / 1000) - 601;
    expect(
      verifySlackSignature(secret, signedHeaders(secret, CHALLENGE_BODY, old), CHALLENGE_BODY),
    ).toBe(false);
  });

  it('rejects requests without Slack signature headers', () => {
    expect(verifySlackSignature(secret, new Headers(), CHALLENGE_BODY)).toBe(false);
  });
});

describe('POST /api/integrations/slack/events', () => {
  it('answers the url_verification handshake with the challenge', async () => {
    const response = await POST(
      new Request('http://x/api/integrations/slack/events', {
        method: 'POST',
        headers: signedHeaders('test-signing-secret', CHALLENGE_BODY),
        body: CHALLENGE_BODY,
      }),
    );
    expect(response.status).toBe(200);
    // Slack requires the body to be exactly the challenge string, not JSON.
    await expect(response.text()).resolves.toBe('q9xT1');
    expect(response.headers.get('content-type')).toContain('text/plain');
  });

  it('refuses an unverifiable signature with 401, never the challenge (OD12-3)', async () => {
    const response = await POST(
      new Request('http://x/api/integrations/slack/events', {
        method: 'POST',
        headers: signedHeaders('wrong-secret', CHALLENGE_BODY),
        body: CHALLENGE_BODY,
      }),
    );
    expect(response.status).toBe(401);
    // The challenge echo is the route's one trust signal: a refused request
    // must not receive it — not as the body, and not inside a JSON wrapper.
    const body = await response.text();
    expect(body).not.toBe('q9xT1');
    expect(body).not.toContain('q9xT1');
  });

  it('refuses a deployed environment without a signing secret', async () => {
    for (const appEnv of ['production', 'preview', 'ci'] as const) {
      vi.mocked(getEnv).mockReturnValue({ appEnv } as ReturnType<typeof getEnv>);
      const response = await POST(
        new Request('http://x/api/integrations/slack/events', {
          method: 'POST',
          body: CHALLENGE_BODY,
        }),
      );
      expect(response.status, appEnv).toBe(503);
      await expect(response.json()).resolves.toMatchObject({ error: expect.any(String) });
    }
  });

  it('still accepts an unsigned event in the local sandbox without a signing secret', async () => {
    vi.mocked(getEnv).mockReturnValue({ appEnv: 'sandbox' } as ReturnType<typeof getEnv>);
    const body = JSON.stringify({ type: 'url_verification', challenge: 'open-sesame' });
    const response = await POST(
      new Request('http://x/api/integrations/slack/events', { method: 'POST', body }),
    );
    expect(response.status).toBe(200);
    await expect(response.text()).resolves.toBe('open-sesame');
  });

  it('still returns a JSON outcome for a signed event_callback', async () => {
    const body = JSON.stringify({
      type: 'event_callback',
      event: {
        type: 'message',
        channel: 'C123',
        text: 'hello',
        ts: '1728732000.000100',
        subtype: 'message_changed',
      },
    });
    const response = await POST(
      new Request('http://x/api/integrations/slack/events', {
        method: 'POST',
        headers: signedHeaders('test-signing-secret', body),
        body,
      }),
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      action: 'ignored',
      reason: 'subtype_message_changed',
    });
  });

  it('answers unrecognized payloads with an ignored outcome, not an error', async () => {
    const body = 'not json at all';
    const response = await POST(
      new Request('http://x/api/integrations/slack/events', {
        method: 'POST',
        headers: signedHeaders('test-signing-secret', body),
        body,
      }),
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      action: 'ignored',
      reason: 'unrecognized_payload',
    });
  });

  it('kicks the background sweeps from the intake request (DB-3)', async () => {
    vi.mocked(getEnv).mockReturnValue({ appEnv: 'sandbox' } as ReturnType<typeof getEnv>);
    vi.mocked(intakeSlackEvent).mockResolvedValue({
      action: 'received',
      organizationId: 'org-1',
      conversationId: 'c-1',
      created: true,
    });
    const body = JSON.stringify({
      type: 'event_callback',
      event: { type: 'message', channel: 'C123', text: 'hello', ts: '1728732000.000100' },
    });
    const response = await POST(
      new Request('http://x/api/integrations/slack/events', {
        method: 'POST',
        headers: signedHeaders('test-signing-secret', body),
        body,
      }),
    );
    expect(response.status).toBe(200);
    expect(after).toHaveBeenCalledTimes(1);
  });
});
