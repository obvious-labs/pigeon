/**
 * The widget messages route's intake kick (DB-3): a visitor message is an
 * intake request, so the freshness-sensitive sweeps ride it through
 * `after()` instead of waiting for a clock Hobby does not allow.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/server', () => ({ after: vi.fn() }));
vi.mock('@/db', () => ({ getDb: vi.fn() }));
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
import { POST } from './route';
import { authorizeWidgetKey, parseWidgetBody } from '../shared';
import { readWidgetChatState } from '@/core/conversations/widget-phase';
import { sendVisitorMessage } from '@/core/conversations/visitor';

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
