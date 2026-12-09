import { createElement } from 'react';
import { prerender } from 'react-dom/static';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { listConversationSubjects, listOpenHunches } from '@/data-access/flocks';

// The queue page's edges, stubbed so prerender runs without a request scope.
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  notFound: () => {
    throw new Error('notFound');
  },
}));
vi.mock('@/auth/session', () => ({
  requireAuthSession: async () => ({ user: { id: 'user-1' } }),
}));
vi.mock('@/db', () => ({ getDb: () => ({}) }));
vi.mock('@/core/workspace', () => ({ resolveWorkspaceId: async () => 'org-1' }));
vi.mock('@/core/conversations/queue', () => ({
  getInboxSidebar: async () => ({ pigeonholes: [] }),
  listInboxRows: async () => [],
  listPigeonholeRows: async () => [],
  countInboxRows: async () => 0,
  countPigeonholeRows: async () => 0,
}));
vi.mock('@/data-access/flocks', () => ({
  listOpenHunches: vi.fn(),
  listConversationSubjects: vi.fn(),
}));
// The over-limit notice (W-67) reads the workspace's meter; a Fledgling
// subscription far under the limit keeps the notice out of these renders.
vi.mock('@/data-access/billing', () => ({
  getOrCreateSubscription: async () => ({ plan: 'fledgling', conversationsUsed: 0 }),
}));

/**
 * Renders the /inbox/all queue page through React's static prerender, the
 * same way SiteFooter.test.ts renders a server page. Returns the HTML
 * string, so a test can prove the banner's markup lands above the list's.
 */
async function renderQueuePage(): Promise<string> {
  const { default: QueuePage } = await import('./page');
  const { prelude } = await prerender(
    createElement(QueuePage, {
      params: Promise.resolve({ hole: 'all' }),
      searchParams: Promise.resolve({}),
    }),
  );
  let html = '';
  const reader = prelude.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    html += new TextDecoder().decode(value);
  }
  return html;
}

type OpenHunch = Awaited<ReturnType<typeof listOpenHunches>>[number];

/** A stub hunch shaped like the data-access row the page reads. */
function hunchStub(overrides: Partial<OpenHunch> = {}): OpenHunch {
  return {
    id: 'hunch-1',
    organizationId: 'org-1',
    fingerprint: 'pause plan',
    sampleSize: 7,
    sampleConversationIds: ['cnv-1', 'cnv-2'],
    flockId: null,
    dismissedAt: null,
    createdAt: new Date('2026-12-08T09:00:00Z'),
    ...overrides,
  } as OpenHunch;
}

beforeEach(() => {
  vi.mocked(listConversationSubjects).mockResolvedValue(['Pausing our plan for the summer']);
});

describe('the hunch banner mount on the inbox screen (K-2)', () => {
  it('renders the banner above the inbox list when a hunch is open', async () => {
    vi.mocked(listOpenHunches).mockResolvedValue([hunchStub()]);
    const html = await renderQueuePage();

    expect(html).toContain('Ami has a hunch: 7 messages');
    // The quotes come back HTML-escaped in the prerendered markup.
    expect(html).toContain('Pausing our plan for the summer&quot; from 7 different teams.');
    // Above the list: the banner precedes both the queue's title and its rows.
    const bannerAt = html.indexOf('Ami has a hunch');
    expect(bannerAt).toBeGreaterThan(-1);
    expect(bannerAt).toBeLessThan(html.indexOf('pg-queue-title'));
    expect(bannerAt).toBeLessThan(html.indexOf('pg-queue-rows'));
  });

  it('renders no banner when there is no open hunch', async () => {
    vi.mocked(listOpenHunches).mockResolvedValue([]);
    const html = await renderQueuePage();

    expect(html).not.toContain('Ami has a hunch');
    expect(html).toContain('pg-queue-rows');
  });
});
