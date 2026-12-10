/**
 * The real Slack connect plumbing's discovery calls, offline (Sa6qoabJ):
 * the transport is injected, so pagination, the member-and-not-archived
 * filter and the error mapping run against scripted Slack responses.
 */
import { describe, expect, it } from 'vitest';

import { getSlackChannelInfo, listSlackChannels } from './real';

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

describe('listSlackChannels', () => {
  it('follows the cursor across pages and keeps only member, unarchived channels', async () => {
    const { fetch, calls } = scriptedFetch([
      {
        status: 200,
        body: {
          ok: true,
          channels: [
            { id: 'C-member', name: 'fieldnote-support', is_member: true, is_archived: false },
            // The bot cannot read — nor receive events for — a channel it
            // has not joined, and an archived one carries no new message.
            { id: 'C-outsider', name: 'not-ours', is_member: false, is_archived: false },
            { id: 'C-old', name: 'retired', is_member: true, is_archived: true },
          ],
          response_metadata: { next_cursor: 'page-two' },
        },
      },
      {
        status: 200,
        body: {
          ok: true,
          channels: [{ id: 'C-second', name: 'second-page', is_member: true }],
          response_metadata: { next_cursor: '' },
        },
      },
    ]);

    const result = await listSlackChannels({ botToken: 'xoxb-test', fetchImpl: fetch });

    expect(result).toEqual({
      ok: true,
      channels: [
        { channelId: 'C-member', name: 'fieldnote-support' },
        { channelId: 'C-second', name: 'second-page' },
      ],
    });
    expect(calls).toHaveLength(2);
    expect(calls[0]?.url).toContain('conversations.list');
    expect(calls[0]?.url).toContain('types=public_channel%2Cprivate_channel');
    expect(calls[1]?.url).toContain('cursor=page-two');
    expect(calls[0]?.init).toMatchObject({
      headers: { authorization: 'Bearer xoxb-test' },
    });
  });

  it('maps Slack\u2019s refusal to an honest failure naming the reason', async () => {
    const { fetch } = scriptedFetch([{ status: 200, body: { ok: false, error: 'missing_scope' } }]);
    const result = await listSlackChannels({ botToken: 'xoxb-test', fetchImpl: fetch });
    expect(result).toEqual({ ok: false, reason: 'missing_scope' });
  });
});

describe('getSlackChannelInfo', () => {
  it('returns the channel name the token can see', async () => {
    const { fetch, calls } = scriptedFetch([
      { status: 200, body: { ok: true, channel: { id: 'C-new', name: 'joined-later' } } },
    ]);
    const result = await getSlackChannelInfo({
      botToken: 'xoxb-test',
      channelId: 'C-new',
      fetchImpl: fetch,
    });
    expect(result).toEqual({ ok: true, name: 'joined-later' });
    expect(calls[0]?.url).toContain('conversations.info?channel=C-new');
  });

  it('maps a refused lookup (the no-vote) to a failure, not a crash', async () => {
    const { fetch } = scriptedFetch([
      { status: 200, body: { ok: false, error: 'channel_not_found' } },
    ]);
    const result = await getSlackChannelInfo({
      botToken: 'xoxb-test',
      channelId: 'C-foreign',
      fetchImpl: fetch,
    });
    expect(result).toEqual({ ok: false, reason: 'channel_not_found' });
  });
});
