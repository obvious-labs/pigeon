import { describe, expect, it, vi } from 'vitest';

import { createFeedbackDelivery, createRealFeedbackDelivery } from './index';
import { createFeedbackDeliveryDouble } from '@/emulated/feedback-delivery-double';
import type { FeedbackDeliveryNote } from './types';

const note: FeedbackDeliveryNote = {
  noteId: 'note-1',
  title: 'Snooze the whole flock',
  body: 'Snooze the whole flock, not just one conversation.',
  authorName: 'Wren Castellanos',
  workspaceName: 'Bird Seed',
  createdAt: new Date('2026-12-08T09:40:00Z'),
};

describe('createFeedbackDelivery', () => {
  it('returns the injected double in emulated mode', () => {
    const double = createFeedbackDeliveryDouble();
    expect(createFeedbackDelivery('emulated', double)).toBe(double);
  });

  it('falls back to the scripted double in emulated mode', () => {
    const delivery = createFeedbackDelivery('emulated');
    // The double carries its recording outboxes; the real adapters do not.
    expect('issues' in delivery).toBe(true);
    expect('slackPosts' in delivery).toBe(true);
  });
});

describe('createRealFeedbackDelivery', () => {
  it('skips the GitHub issue when the destination repo is unset (todo_UrUPmVH0)', async () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const delivery = createRealFeedbackDelivery({
        githubAppId: '12345',
        githubPrivateKey: 'key',
      });
      const result = await delivery.createFeedbackIssue(note);
      expect(result).toEqual({
        ok: false,
        reason: 'The feedback issue repo is not configured.',
        skipped: true,
      });
      expect(spy).toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it('skips Slack and logs when the webhook URL is unset', async () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const delivery = createRealFeedbackDelivery({});
      const result = await delivery.postFeedbackSlackMessage(note);
      expect(result).toEqual({
        ok: false,
        reason: 'The Slack feedback webhook is not configured.',
        skipped: true,
      });
      expect(spy).toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it('posts the note to the Slack webhook as a text payload', async () => {
    const posts: Array<{ url: string; body: string }> = [];
    // The real adapters are composed from transport injectables; reach one
    // through the internal factories by stubbing global fetch for the post.
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
      posts.push({ url: String(url), body: String(init?.body) });
      return new Response('{}', { status: 200 });
    }) as typeof fetch;
    try {
      const delivery = createRealFeedbackDelivery({
        slackWebhookUrl: 'https://hooks.slack.com/services/T000/B000/xyz',
      });
      const result = await delivery.postFeedbackSlackMessage(note);
      expect(result).toEqual({ ok: true });
      expect(posts).toHaveLength(1);
      expect(posts[0]?.url).toBe('https://hooks.slack.com/services/T000/B000/xyz');
      expect(JSON.parse(posts[0]!.body).text).toContain('Wren Castellanos');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
