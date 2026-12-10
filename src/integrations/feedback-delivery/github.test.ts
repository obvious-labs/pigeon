import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

import { createGithubFeedbackIssueCreator } from './github';
import type { FeedbackDeliveryNote } from './types';

/** A throwaway keypair: the JWT test proves the signature it made. */
const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});

const note: FeedbackDeliveryNote = {
  noteId: 'note-1',
  title: 'Snooze the whole flock',
  body: 'Snooze the whole flock, not just one conversation.',
  authorName: 'Wren Castellanos',
  workspaceName: 'Bird Seed',
  createdAt: new Date('2026-12-08T09:40:00Z'),
};

interface RecordedRequest {
  url: string;
  method: string;
  body?: string;
}

/** A stub transport answering GitHub's App-token flow and issue create. */
function githubStub(responses: {
  installations?: unknown;
  token?: string;
  labelStatus?: number;
  issue?: unknown;
  search?: unknown;
}) {
  const requests: RecordedRequest[] = [];
  const fetchImpl = (async (url: string | URL, init?: RequestInit) => {
    const request: RecordedRequest = {
      url: String(url),
      method: init?.method ?? 'GET',
      body: typeof init?.body === 'string' ? init.body : undefined,
    };
    requests.push(request);
    const path = request.url.replace('https://api.github.com', '');
    const jsonResponse = (status: number, data: unknown) =>
      new Response(JSON.stringify(data), { status });
    if (path === '/app/installations') {
      return jsonResponse(200, responses.installations ?? []);
    }
    if (path.startsWith('/app/installations/')) {
      return jsonResponse(201, { token: responses.token, expires_at: '2026-12-08T10:00:00Z' });
    }
    if (path.startsWith('/search/issues')) {
      return jsonResponse(200, responses.search ?? { total_count: 0, items: [] });
    }
    if (path === '/repos/obvious-labs/pigeon/labels/feedback') {
      return jsonResponse(responses.labelStatus ?? 200, { name: 'feedback' });
    }
    if (path === '/repos/obvious-labs/pigeon/issues') {
      return jsonResponse(
        201,
        responses.issue ?? {
          number: 123,
          html_url: 'https://github.com/obvious-labs/pigeon/issues/123',
        },
      );
    }
    return jsonResponse(404, { message: 'Not Found' });
  }) as typeof fetch;
  return { requests, fetchImpl };
}

describe('createGithubFeedbackIssueCreator', () => {
  it('skips when the App credentials are unset', async () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      // The repo is set, so the credential gate is what fires; the
      // no-repo-at-all case is pinned by the test above.
      const create = createGithubFeedbackIssueCreator({ repo: 'obvious-labs/pigeon' });
      const result = await create(note);
      expect(result).toEqual({
        ok: false,
        reason: 'GitHub App credentials are not configured.',
        skipped: true,
      });
      expect(spy).toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it('skips, without calling GitHub, when the destination repo is unset (todo_UrUPmVH0)', async () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const { requests, fetchImpl } = githubStub({
      installations: [{ id: 42, account: { login: 'obvious-labs' } }],
    });
    try {
      // Credentials present, but no FEEDBACK_ISSUE_REPO: delivery stays off —
      // the destination is never guessed.
      const create = createGithubFeedbackIssueCreator({
        appId: '12345',
        privateKey,
        fetchImpl,
      });
      const result = await create(note);
      expect(result).toEqual({
        ok: false,
        reason: 'The feedback issue repo is not configured.',
        skipped: true,
      });
      expect(spy).toHaveBeenCalled();
      expect(requests).toHaveLength(0);
    } finally {
      spy.mockRestore();
    }
  });

  it('mints the token from the installation that owns the destination repo', async () => {
    const { requests, fetchImpl } = githubStub({
      installations: [
        { id: 7, account: { login: 'someone-else' } },
        { id: 42, account: { login: 'obvious-labs' } },
      ],
      token: 'install-token',
    });
    const create = createGithubFeedbackIssueCreator({
      appId: '12345',
      privateKey,
      repo: 'obvious-labs/pigeon',
      fetchImpl,
    });
    await create(note);
    expect(requests.some((r) => r.url.includes('/app/installations/42/access_tokens'))).toBe(true);
    expect(requests.some((r) => r.url.includes('/app/installations/7/access_tokens'))).toBe(false);
  });

  it('mints an installation token and creates the labeled issue with the right content', async () => {
    const { requests, fetchImpl } = githubStub({
      installations: [{ id: 42, account: { login: 'obvious-labs' } }],
      token: 'install-token',
      labelStatus: 200,
    });
    const create = createGithubFeedbackIssueCreator({
      appId: '12345',
      privateKey,
      repo: 'obvious-labs/pigeon',
      fetchImpl,
    });
    const result = await create(note);
    expect(result).toEqual({
      ok: true,
      issueUrl: 'https://github.com/obvious-labs/pigeon/issues/123',
    });
    expect(
      requests.some((r) => r.url === '/app/installations' || r.url.endsWith('/app/installations')),
    ).toBe(true);
    expect(requests.some((r) => r.url.includes('/app/installations/42/access_tokens'))).toBe(true);
    const issuePost = requests.find((r) => r.url.endsWith('/repos/obvious-labs/pigeon/issues'));
    expect(issuePost).toBeDefined();
    const payload = JSON.parse(issuePost!.body!);
    expect(payload.title).toBe('Snooze the whole flock');
    expect(payload.body).toContain('Snooze the whole flock, not just one conversation.');
    expect(payload.body).toContain('Wren Castellanos');
    expect(payload.body).toContain('feedback-note:note-1');
    expect(payload.labels).toEqual(['feedback']);
  });

  it('creates the issue without the label when the repo has none', async () => {
    const { requests, fetchImpl } = githubStub({
      installations: [{ id: 42, account: { login: 'obvious-labs' } }],
      token: 'install-token',
      labelStatus: 404,
    });
    const create = createGithubFeedbackIssueCreator({
      appId: '12345',
      privateKey,
      repo: 'obvious-labs/pigeon',
      fetchImpl,
    });
    await create(note);
    const issuePost = requests.find((r) => r.url.endsWith('/repos/obvious-labs/pigeon/issues'));
    expect(JSON.parse(issuePost!.body!).labels).toBeUndefined();
  });

  it('returns the existing issue instead of re-creating when the marker is already there', async () => {
    const { fetchImpl } = githubStub({
      installations: [{ id: 42, account: { login: 'obvious-labs' } }],
      token: 'install-token',
      search: {
        total_count: 1,
        items: [{ html_url: 'https://github.com/obvious-labs/pigeon/issues/99' }],
      },
    });
    const create = createGithubFeedbackIssueCreator({
      appId: '12345',
      privateKey,
      repo: 'obvious-labs/pigeon',
      fetchImpl,
    });
    const result = await create(note);
    expect(result).toEqual({
      ok: true,
      issueUrl: 'https://github.com/obvious-labs/pigeon/issues/99',
    });
  });

  it('returns a failed result, never a throw, when the API is down', async () => {
    const fetchImpl = (async () => {
      throw new Error('connection refused');
    }) as typeof fetch;
    const create = createGithubFeedbackIssueCreator({
      appId: '12345',
      privateKey,
      repo: 'obvious-labs/pigeon',
      fetchImpl,
    });
    const result = await create(note);
    expect(result).toMatchObject({
      ok: false,
      reason: expect.stringContaining('connection refused'),
    });
  });
});
