import { describe, expect, it, vi } from 'vitest';

import { createSlackFeedbackPoster } from './slack';

/**
 * The timeout fix (OD4-05): the real transport races a deadline like the
 * signup-alert's (T7) — a webhook that never settles must reject within
 * the budget instead of holding the delivery (and its caller) open. The
 * budget is injectable so these tests prove the deadline in milliseconds
 * rather than waiting out the production five seconds.
 */

const note = {
  noteId: 'note-1',
  title: 'Snooze the whole flock',
  body: 'Snooze the whole flock, not just one conversation.',
  authorName: 'Wren Castellanos',
  workspaceName: 'Bird Seed',
  createdAt: new Date('2026-12-08T09:40:00Z'),
};

/** A fetch that never settles on its own but rejects when aborted — a hung socket. */
function hungFetch(): typeof fetch {
  return vi.fn((_url: string | URL, init?: RequestInit) => {
    return new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new Error('The request was aborted.')));
    }) as unknown as typeof fetch;
  }) as unknown as typeof fetch;
}

describe('createSlackFeedbackPoster', () => {
  it('deadlines the real post: a hung webhook resolves as a failed result, fast', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = hungFetch();
    const startedAt = Date.now();
    try {
      const poster = createSlackFeedbackPoster({
        webhookUrl: 'https://hooks.slack.com/services/T000/B000/xyz',
        timeoutMs: 25,
      });
      const result = await poster(note);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.skipped).toBeUndefined();
      }
      // The deadline, not a test-side timeout, ended the await: well under
      // the seconds a hung post without the signal used to take.
      expect(Date.now() - startedAt).toBeLessThan(2_000);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('still posts successfully under the deadline', async () => {
    const posts: Array<{ url: string; body: string }> = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
      posts.push({ url: String(url), body: String(init?.body) });
      return new Response('{}', { status: 200 });
    }) as typeof fetch;
    try {
      const poster = createSlackFeedbackPoster({
        webhookUrl: 'https://hooks.slack.com/services/T000/B000/xyz',
        timeoutMs: 5_000,
      });
      const result = await poster(note);
      expect(result).toEqual({ ok: true });
      expect(JSON.parse(posts[0]!.body).text).toContain('Wren Castellanos');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
