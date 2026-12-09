/**
 * The sync reads against an injected fetch: history listing from a cursor,
 * the 404 → expired-cursor signal, full-body decoding, and the no-sender
 * rule. No network, no secrets — the same offline posture as api.test.ts.
 */
import { describe, expect, it } from 'vitest';

import {
  fetchGmailMessageFull,
  getProfileHistoryId,
  GmailHistoryExpiredError,
  listGmailHistory,
  listGmailWindow,
} from './api';

function fetchJson(body: unknown, status = 200): typeof fetch {
  return (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;
}

describe('listGmailHistory', () => {
  it('returns the message ids added after the cursor and the newest history id', async () => {
    const impl = fetchJson({
      history: [
        { id: 'h2', messages: [{ id: 'a', threadId: 't1' }] },
        { id: 'h3', messages: [{ id: 'b', threadId: 't2' }] },
      ],
      historyId: '9',
    });
    const result = await listGmailHistory({ accessToken: 'tok', fetchImpl: impl }, '5');
    expect(result).toEqual({ messageIds: ['a', 'b'], nextHistoryId: '9' });
  });

  it('dedupes a message id Gmail reports in two history entries', async () => {
    const impl = fetchJson({
      history: [
        { id: 'h2', messages: [{ id: 'a', threadId: 't1' }] },
        { id: 'h3', messages: [{ id: 'a', threadId: 't1' }] },
      ],
      historyId: '9',
    });
    const result = await listGmailHistory({ accessToken: 'tok', fetchImpl: impl }, '5');
    expect(result.messageIds).toEqual(['a']);
  });

  it('raises the expired-cursor error on a 404 instead of reading an empty list', async () => {
    const impl = fetchJson({ error: { code: 404 } }, 404);
    await expect(
      listGmailHistory({ accessToken: 'tok', fetchImpl: impl }, '5'),
    ).rejects.toBeInstanceOf(GmailHistoryExpiredError);
  });

  it('throws an ordinary error on any other non-2xx', async () => {
    const impl = fetchJson({ error: { code: 500 } }, 500);
    await expect(listGmailHistory({ accessToken: 'tok', fetchImpl: impl }, '5')).rejects.toThrow(
      'Gmail history failed (500).',
    );
  });
});

describe('listGmailWindow', () => {
  /** A fetch stub that answers each page URL from a map. */
  function fetchPages(pages: Record<string, unknown>): typeof fetch {
    return (async (input: RequestInfo | URL) => {
      const url = String(input);
      const body = pages[url.includes('pageToken=') ? (url.split('pageToken=')[1] ?? '') : 'first'];
      return new Response(JSON.stringify(body), { status: 200 });
    }) as typeof fetch;
  }

  it('queries the chosen newer_than window and returns the ids', async () => {
    let requested = '';
    const impl = (async (input: RequestInfo | URL) => {
      requested = String(input);
      return new Response(JSON.stringify({ messages: [{ id: 'a' }, { id: 'b' }] }), {
        status: 200,
      });
    }) as typeof fetch;
    const result = await listGmailWindow({ accessToken: 'tok', fetchImpl: impl }, 7);
    expect(result).toEqual(['a', 'b']);
    expect(requested).toContain('q=newer_than%3A7d');
    expect(requested).toContain('maxResults=500');
  });

  it('follows page tokens and dedupes an id listed on two pages', async () => {
    const impl = fetchPages({
      first: { messages: [{ id: 'a' }, { id: 'b' }], nextPageToken: 'PAGE2' },
      PAGE2: { messages: [{ id: 'b' }, { id: 'c' }] },
    });
    const result = await listGmailWindow({ accessToken: 'tok', fetchImpl: impl }, 30);
    expect(result).toEqual(['a', 'b', 'c']);
  });

  it('throws an ordinary error on a non-2xx', async () => {
    const impl = fetchJson({ error: { code: 500 } }, 500);
    await expect(listGmailWindow({ accessToken: 'tok', fetchImpl: impl }, 7)).rejects.toThrow(
      'Gmail window list failed (500).',
    );
  });
});

describe('getProfileHistoryId', () => {
  it('returns the profile historyId', async () => {
    const impl = fetchJson({ historyId: '42' });
    await expect(getProfileHistoryId({ accessToken: 'tok', fetchImpl: impl })).resolves.toBe('42');
  });

  it('refuses a profile without a historyId', async () => {
    const impl = fetchJson({});
    await expect(getProfileHistoryId({ accessToken: 'tok', fetchImpl: impl })).rejects.toThrow(
      'Gmail profile returned no historyId',
    );
  });
});

describe('fetchGmailMessageFull', () => {
  it('decodes a base64url top-level body and the headers', async () => {
    const body = Buffer.from('Hello from the sync.', 'utf8').toString('base64url');
    const impl = fetchJson({
      id: 'm1',
      threadId: 't1',
      internalDate: '1796840000000',
      payload: {
        headers: [
          { name: 'From', value: 'Nell <nell@x.example>' },
          { name: 'To', value: 'support@birdseed.example' },
          { name: 'Subject', value: 'Hi' },
        ],
        body: { data: body },
      },
    });
    const message = await fetchGmailMessageFull({ accessToken: 'tok', fetchImpl: impl }, 'm1');
    expect(message).toMatchObject({
      id: 'm1',
      threadId: 't1',
      from: 'Nell <nell@x.example>',
      to: 'support@birdseed.example',
      subject: 'Hi',
      body: 'Hello from the sync.',
    });
  });

  it('reads the text/plain part of a multipart body', async () => {
    const text = Buffer.from('the plain part', 'utf8').toString('base64url');
    const impl = fetchJson({
      id: 'm2',
      threadId: 't2',
      payload: {
        headers: [{ name: 'From', value: 'a@b.example' }],
        parts: [
          {
            mimeType: 'text/html',
            body: { data: Buffer.from('<p>html</p>').toString('base64url') },
          },
          { mimeType: 'text/plain', body: { data: text } },
        ],
      },
    });
    const message = await fetchGmailMessageFull({ accessToken: 'tok', fetchImpl: impl }, 'm2');
    expect(message?.body).toBe('the plain part');
  });

  it('returns null for a message with no sender (a draft)', async () => {
    const impl = fetchJson({ id: 'm3', threadId: 't3', payload: { headers: [] } });
    const message = await fetchGmailMessageFull({ accessToken: 'tok', fetchImpl: impl }, 'm3');
    expect(message).toBeNull();
  });
});
