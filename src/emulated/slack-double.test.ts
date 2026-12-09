import { describe, expect, it } from 'vitest';
import { createSlackDouble, type SentSlackReply } from './slack-double';

describe('the Slack double', () => {
  it('connects and reports the shared channels', async () => {
    const slack = createSlackDouble();
    await expect(slack.connect()).resolves.toEqual({ ok: true, sharedChannels: 2 });
  });

  it('serves messages from a shared channel only', async () => {
    const slack = createSlackDouble({
      messages: [
        {
          channelId: 'C-support',
          threadId: 't1',
          author: 'viktor',
          text: 'It crashed again',
          sentAt: '2026-12-08T09:05:00.000Z',
        },
      ],
    });
    await expect(slack.fetchSharedChannelMessages('C-support')).resolves.toHaveLength(1);
    await expect(slack.fetchSharedChannelMessages('C-feedback')).resolves.toHaveLength(0);
  });

  it('posts replies in-thread and records them in the outbox', async () => {
    const slack = createSlackDouble();
    await expect(
      slack.postReply({ channelId: 'C-support', threadId: 't1', text: 'Try version 2.3.' }),
    ).resolves.toMatchObject({ ok: true });
    expect(slack.outbox satisfies readonly SentSlackReply[]).toHaveLength(1);
    expect(slack.outbox[0]).toMatchObject({ threadId: 't1', text: 'Try version 2.3.' });
  });

  it('refuses a reply whose thread carries no channel (a ts cannot name a channel)', async () => {
    const slack = createSlackDouble();
    await expect(slack.postReply({ channelId: null, threadId: 't1', text: 'hi' })).resolves.toEqual(
      {
        ok: false,
        reason: 'The Slack channel this thread lives in was not stored.',
      },
    );
    expect(slack.outbox).toHaveLength(0);
  });

  it('models the person declining on Slack page (W-53: nothing was read)', async () => {
    const slack = createSlackDouble();
    slack.setConnected(false);
    await expect(slack.connect()).resolves.toEqual({
      ok: false,
      reason: 'Slack was not connected. Nothing was read.',
    });
    await expect(slack.fetchSharedChannelMessages('C-support')).rejects.toMatchObject({
      fault: { kind: 'declined' },
    });
    await expect(
      slack.postReply({ channelId: 'C-support', threadId: 't1', text: 'hi' }),
    ).rejects.toMatchObject({
      fault: { kind: 'declined' },
    });
    expect(slack.outbox).toHaveLength(0);
  });

  it('models a revoked connection (W-59)', async () => {
    const slack = createSlackDouble();
    slack.switches.revoke();
    await expect(slack.connect()).rejects.toMatchObject({ fault: { kind: 'revoked' } });
  });
});
