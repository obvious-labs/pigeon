/**
 * The real Slack reply adapter, offline (OD12-4): the transport is injected,
 * so the chat.postMessage request shape (channel + thread_ts + text under
 * the stored bot token), the honest-failure mapping and the missing-channel
 * refusal all run against scripted Slack responses. The live round-trip
 * against the Bird Seed token is the checker's walk; these pins are what CI
 * holds onto afterwards.
 */
import { describe, expect, it } from 'vitest';

import { createSlackApiConnector } from './api';

/** A transport scripting one response per call, in order. */
function scriptedFetch(responses: Array<{ status: number; body: unknown }>): {
  fetch: typeof fetch;
  calls: Array<{ url: string; init?: RequestInit }>;
} {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  let index = 0;
  const doFetch: typeof fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    const next = responses[index] ?? { status: 500, body: {} };
    index += 1;
    return new Response(JSON.stringify(next.body), {
      status: next.status,
      headers: { 'content-type': 'application/json' },
    });
  };
  return { fetch: doFetch, calls };
}

const REPLY = {
  channelId: 'C-shared-support',
  threadId: '1779000000.100100',
  text: 'Try version 2.3.',
};

describe('the real Slack reply adapter (OD12-4)', () => {
  it('posts the reply through chat.postMessage with the stored bot token, channel and thread_ts', async () => {
    const { fetch, calls } = scriptedFetch([
      { status: 200, body: { ok: true, ts: '1779000100.000200' } },
    ]);
    const connector = createSlackApiConnector({ botToken: 'xoxb-live-token', fetchImpl: fetch });

    const result = await connector.postReply(REPLY);

    expect(result).toMatchObject({ ok: true });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toContain('https://slack.com/api/chat.postMessage');
    expect(calls[0]?.init).toMatchObject({
      method: 'POST',
      headers: { authorization: 'Bearer xoxb-live-token' },
    });
    // thread_ts preserved: the reply lands in the customer's thread, not a
    // new one — the exact words Slack's API takes.
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({
      channel: 'C-shared-support',
      thread_ts: '1779000000.100100',
      text: 'Try version 2.3.',
    });
  });

  it('surfaces Slack\u2019s error as an honest failure that names Slack, never a fabricated success', async () => {
    const { fetch } = scriptedFetch([
      { status: 200, body: { ok: false, error: 'channel_not_found' } },
    ]);
    const connector = createSlackApiConnector({ botToken: 'xoxb-live-token', fetchImpl: fetch });

    const result = await connector.postReply(REPLY);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toContain('Slack');
      expect(result.reason).toContain('channel_not_found');
    }
  });

  it('maps an HTTP-level failure to an honest failure naming Slack, not a success', async () => {
    const { fetch } = scriptedFetch([{ status: 503, body: {} }]);
    const connector = createSlackApiConnector({ botToken: 'xoxb-live-token', fetchImpl: fetch });

    const result = await connector.postReply(REPLY);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('Slack');
  });

  it('refuses a thread with no stored channel honestly instead of guessing (C-11)', async () => {
    const { fetch, calls } = scriptedFetch([]);
    const connector = createSlackApiConnector({ botToken: 'xoxb-live-token', fetchImpl: fetch });

    const result = await connector.postReply({ ...REPLY, channelId: null });

    expect(result).toEqual({
      ok: false,
      reason: 'The Slack channel this thread lives in was not stored.',
    });
    // Nothing reached Slack: a ts alone cannot be resolved back to a channel.
    expect(calls).toHaveLength(0);
  });
});
