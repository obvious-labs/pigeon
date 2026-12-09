import { describe, expect, it } from 'vitest';

import { createGmailApiConnector, fetchGmailInbox, parseGmailMessage, sendGmailReply } from './api';

/**
 * The real Gmail adapter offline: parseGmailMessage's header mapping, the
 * inbox read and the reply send through an injected fetch, so no test needs
 * Google (the W-7 scopes' read-and-send boundary).
 */

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status });
}

const MESSAGE_RESPONSE = {
  id: 'msg-1',
  threadId: 'thread-1',
  snippet: 'Any chance of a dark theme?',
  internalDate: '1765194000000',
  payload: {
    headers: [
      { name: 'From', value: 'nell@acme.example' },
      { name: 'To', value: 'support@birdseed.example' },
      { name: 'Subject', value: 'Dark mode, please' },
      { name: 'Date', value: 'Mon, 8 Dec 2026 09:00:00 +0000' },
    ],
  },
};

describe('parseGmailMessage', () => {
  it('maps headers and the snippet onto Pigeon\u2019s incoming email', () => {
    const parsed = parseGmailMessage(MESSAGE_RESPONSE);
    expect(parsed).toMatchObject({
      threadId: 'thread-1',
      from: 'nell@acme.example',
      to: 'support@birdseed.example',
      subject: 'Dark mode, please',
      body: 'Any chance of a dark theme?',
    });
    expect(parsed?.receivedAt).toContain('2026');
  });

  it('returns null for a message with no sender', () => {
    expect(
      parseGmailMessage({
        id: 'x',
        threadId: 't',
        payload: { headers: [{ name: 'Subject', value: 'Hi' }] },
      }),
    ).toBeNull();
  });
});

describe('fetchGmailInbox', () => {
  it('lists the inbox, fetches each message, and drops senderless ones', async () => {
    const calls: string[] = [];
    const fetchImpl = (async (url: RequestInfo | URL) => {
      calls.push(String(url));
      if (String(url).includes('/messages?')) {
        return jsonResponse(200, { messages: [{ id: 'msg-1', threadId: 'thread-1' }] });
      }
      return jsonResponse(200, MESSAGE_RESPONSE);
    }) as typeof fetch;

    const messages = await fetchGmailInbox({ accessToken: 'token', fetchImpl }, 10);
    expect(messages).toHaveLength(1);
    expect(messages[0]?.subject).toBe('Dark mode, please');
    expect(calls.some((url) => url.includes('maxResults=10&labelIds=INBOX'))).toBe(true);
  });

  it('says which call failed with its status', async () => {
    const fetchImpl = (async () => jsonResponse(403, {})) as typeof fetch;
    await expect(fetchGmailInbox({ accessToken: 'token', fetchImpl })).rejects.toThrow(
      'Gmail list failed (403).',
    );
  });
});

describe('sendGmailReply', () => {
  it('posts the reply into the thread and reports the send', async () => {
    let body: unknown;
    const fetchImpl = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      body = JSON.parse(String(init?.body));
      return jsonResponse(200, { id: 'sent-1' });
    }) as typeof fetch;

    const result = await sendGmailReply(
      { accessToken: 'token', fetchImpl },
      {
        to: 'nell@acme.example',
        subject: 'Re: Dark mode, please',
        threadId: 'thread-1',
        text: 'It ships this week.',
      },
    );
    expect(result.ok).toBe(true);
    expect(body).toMatchObject({ threadId: 'thread-1' });
  });

  it('refuses the send with a reason when Gmail says no', async () => {
    const fetchImpl = (async () => jsonResponse(429, {})) as typeof fetch;
    const result = await sendGmailReply(
      { accessToken: 'token', fetchImpl },
      {
        to: 'nell@acme.example',
        subject: 'Re: Dark mode, please',
        threadId: 'thread-1',
        text: 'Hello',
      },
    );
    expect(result).toEqual({ ok: false, reason: 'Gmail send failed (429).' });
  });
});

describe('createGmailApiConnector', () => {
  let lastSendBody: Record<string, unknown>;

  it('reads through the connector seam and sends a reply through the reply API (W-39)', async () => {
    const fetchImpl = (async (url: RequestInfo | URL, init?: RequestInit) => {
      if (String(url).includes('/messages?')) {
        return jsonResponse(200, { messages: [{ id: 'msg-1', threadId: 'thread-1' }] });
      }
      if (String(url).includes('/messages/send')) {
        lastSendBody = JSON.parse(String(init?.body) ?? '{}');
        return jsonResponse(200, { id: 'sent-1' });
      }
      return jsonResponse(200, MESSAGE_RESPONSE);
    }) as typeof fetch;
    const connector = createGmailApiConnector({ accessToken: 'token', fetchImpl });
    await expect(connector.fetchMessages()).resolves.toHaveLength(1);
    await expect(
      connector.sendReply({
        threadId: 'thread-1',
        to: 'nell.abara@fieldnote.example',
        subject: 'Re: I was charged twice this month',
        text: 'Hello',
      }),
    ).resolves.toMatchObject({ ok: true });
    expect(lastSendBody.threadId).toBe('thread-1');
  });

  it('surfaces a Gmail refusal as a reason, not a crash (W-31)', async () => {
    const fetchImpl = (async () => jsonResponse(429, {})) as typeof fetch;
    const connector = createGmailApiConnector({ accessToken: 'token', fetchImpl });
    await expect(
      connector.sendReply({
        threadId: 'thread-1',
        to: 'nell.abara@fieldnote.example',
        subject: 'Re: I was charged twice this month',
        text: 'Hello',
      }),
    ).resolves.toEqual({ ok: false, reason: 'Gmail send failed (429).' });
  });
});
