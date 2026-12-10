/**
 * The widget messages route's kicks (DB-3, D3): a visitor message is an
 * intake request, so the freshness-sensitive sweeps ride the POST through
 * `after()`; the poll GET is the visitor-side beat that sweeps a due
 * person's reply onto the thread.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/server', () => ({ after: vi.fn() }));
vi.mock('@/db', () => ({ getDb: vi.fn(() => 'db-sentinel') }));
vi.mock('@/core/jobs/kicks', () => ({
  runIntakeKicks: vi.fn(),
  runSendKick: vi.fn(),
}));
vi.mock('../shared', () => ({
  authorizeWidgetKey: vi.fn(),
  parseWidgetBody: vi.fn(),
  NO_STORE: {},
}));
vi.mock('@/core/conversations/visitor', () => ({
  sendVisitorMessage: vi.fn(),
  VisitorChatNotFoundError: class extends Error {},
}));
vi.mock('@/core/conversations/widget-phase', () => ({
  readWidgetChatState: vi.fn(),
}));

import { after } from 'next/server';
import { GET, POST } from './route';
import { authorizeWidgetKey, parseWidgetBody } from '../shared';
import { readWidgetChatState } from '@/core/conversations/widget-phase';
import { sendVisitorMessage } from '@/core/conversations/visitor';
import { getDb } from '@/db';
import { runSendKick } from '@/core/jobs/kicks';

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(authorizeWidgetKey).mockResolvedValue({
    organizationId: 'org-1',
  } as never);
  vi.mocked(parseWidgetBody).mockReturnValue({
    kind: 'messages',
    visitorToken: 'visitor-token',
    text: 'I am stuck',
  } as never);
  vi.mocked(sendVisitorMessage).mockResolvedValue({ conversationId: 'c-1' } as never);
  vi.mocked(readWidgetChatState).mockResolvedValue({} as never);
});

describe('POST /api/widget/messages', () => {
  it('kicks the background sweeps from the intake request (DB-3)', async () => {
    const response = await POST(new Request('http://x/api/widget/messages', { method: 'POST' }));
    expect(response.status).toBe(200);
    expect(after).toHaveBeenCalledTimes(1);
  });

  it('kicks nothing when the message is refused', async () => {
    vi.mocked(sendVisitorMessage).mockRejectedValue(new Error('chat gone'));
    const response = await POST(new Request('http://x/api/widget/messages', { method: 'POST' }));
    expect(response.status).toBe(503);
    expect(after).not.toHaveBeenCalled();
  });
});

describe('GET /api/widget/messages', () => {
  function pollRequest(): Request {
    const params = new URLSearchParams({ conversationId: 'c-1', visitorToken: 'visitor-token' });
    return new Request(`http://x/api/widget/messages?${params}`);
  }

  it('kicks the send sweep from the poll (D3): a due person reply rides it onto the thread', async () => {
    const response = await GET(pollRequest());
    expect(response.status).toBe(200);
    expect(after).toHaveBeenCalledTimes(1);
    // The kicked sweep is the send sweep — the dispatchDueDrafts flush a
    // pending composer reply waits for — not the full intake sweep.
    const kick = vi.mocked(after).mock.calls[0]?.[0] as () => void;
    kick();
    expect(runSendKick).toHaveBeenCalledTimes(1);
    expect(runSendKick).toHaveBeenCalledWith(getDb());
  });

  it('kicks nothing for a thread the token does not own', async () => {
    vi.mocked(readWidgetChatState).mockRejectedValue(
      new (await import('@/core/conversations/visitor')).VisitorChatNotFoundError(),
    );
    const response = await GET(pollRequest());
    expect(response.status).toBe(404);
    expect(after).not.toHaveBeenCalled();
  });

  it('kicks nothing when the poll is malformed', async () => {
    const response = await GET(new Request('http://x/api/widget/messages'));
    expect(response.status).toBe(400);
    expect(after).not.toHaveBeenCalled();
  });
});
