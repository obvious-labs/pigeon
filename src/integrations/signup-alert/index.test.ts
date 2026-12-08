import { describe, expect, it, vi } from 'vitest';
import { createSignupAlertSender, signupMessage } from './index';

const signup = {
  workspaceName: 'Bird Seed',
  actorEmail: 'viktor@birdseed.example',
  signedUpAt: '2026-12-08T09:05:00.000Z',
};

describe('signupMessage', () => {
  it('names the workspace and the actor', () => {
    expect(signupMessage(signup)).toBe(
      'New workspace: Bird Seed signed up by viktor@birdseed.example',
    );
  });

  it('names only the workspace when the actor is unknown', () => {
    expect(signupMessage({ ...signup, actorEmail: undefined })).toBe(
      'New workspace: Bird Seed signed up',
    );
  });
});

describe('createSignupAlertSender', () => {
  it('is inert without a webhook URL: nothing is posted and nothing throws', async () => {
    const post = vi.fn();
    const sender = createSignupAlertSender({ post });
    await expect(sender.notifyWorkspaceSignup(signup)).resolves.toBeUndefined();
    expect(post).not.toHaveBeenCalled();
  });

  it('is inert for an empty webhook URL too', async () => {
    const post = vi.fn();
    const sender = createSignupAlertSender({ webhookUrl: '', post });
    await expect(sender.notifyWorkspaceSignup(signup)).resolves.toBeUndefined();
    expect(post).not.toHaveBeenCalled();
  });

  it('posts the notification as a Slack text payload', async () => {
    const posts: Array<{ url: string; body: string }> = [];
    const sender = createSignupAlertSender({
      webhookUrl: 'https://hooks.slack.com/services/T000/B000/xyz',
      post: async (url, body) => {
        posts.push({ url, body });
      },
    });

    await sender.notifyWorkspaceSignup(signup);

    expect(posts).toHaveLength(1);
    expect(posts[0]?.url).toBe('https://hooks.slack.com/services/T000/B000/xyz');
    expect(JSON.parse(posts[0]!.body)).toEqual({
      text: 'New workspace: Bird Seed signed up by viktor@birdseed.example',
    });
  });

  it('swallows a Slack failure so sign-up can never fail on the alert', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const sender = createSignupAlertSender({
        webhookUrl: 'https://hooks.slack.com/services/T000/B000/xyz',
        post: async () => {
          throw new Error('Slack is down');
        },
      });

      await expect(sender.notifyWorkspaceSignup(signup)).resolves.toBeUndefined();
      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy.mock.calls[0]?.[0]).toContain('[signup-alert]');
    } finally {
      errorSpy.mockRestore();
    }
  });
});
