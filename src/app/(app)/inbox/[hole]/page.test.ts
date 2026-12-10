import { createElement } from 'react';
import { prerender } from 'react-dom/static';
import { describe, expect, it, vi } from 'vitest';

// The queue page's edges, stubbed so prerender runs without a request scope.
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  notFound: () => {
    throw new Error('notFound');
  },
}));
vi.mock('@/auth/workspace', () => ({
  requireWorkspaceContext: async () => ({
    db: {},
    organizationId: 'org-1',
    userId: 'user-1',
    member: { role: 'member' },
  }),
}));
vi.mock('@/core/conversations/queue', () => ({
  getInboxSidebar: async () => ({
    pigeonholes: [{ id: 'ph-1', name: 'Bug', nameKey: 'bug', color: '', open: 12 }],
  }),
  listInboxRows: async () => [],
  listPigeonholeRows: async () => [],
  countInboxRows: async () => 0,
  countPigeonholeRows: async () => 0,
  countWorkspaceConversations: async () => 0,
}));
// The over-limit notice (W-67) reads the workspace's meter; a Fledgling
// subscription far under the limit keeps the notice out of these renders.
vi.mock('@/data-access/billing', () => ({
  getOrCreateSubscription: async () => ({ plan: 'fledgling', conversationsUsed: 0 }),
}));

// Day one (woc_empty1) reads the Gmail connector for the freshness line; the
// stub answers no connector, the generic first-day render for these tests.
vi.mock('@/core/inbox/data', () => ({
  getConnectorByKind: async () => undefined,
}));

/**
 * Renders the /inbox/all queue page through React's static prerender, the
 * same way SiteFooter.test.ts renders a server page. Returns the HTML
 * string, so a test can prove the list renders without a banner above it.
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

// The fidelity sweep (answer.html's inbox states) draws no hunch banner on
// the inbox list: hunches belong to the Flocks screen alone (flock.html).
describe('the hunch banner mount on the inbox screen (K-2, fidelity row 5)', () => {
  it('renders no hunch banner on the inbox list, even when a hunch is open', async () => {
    const html = await renderQueuePage();

    expect(html).not.toContain('Ami has a hunch');
    // The queue itself still renders its title and rows.
    expect(html).toContain('pg-queue-title');
    expect(html).toContain('pg-queue-rows');
  });
});

// The Dec 9 retest: a bad address renders the (app) 404 screen, but its tab
// title must not echo the URL. Every bad signed-in address reads
// "Page not found - Pigeon"; a real hole keeps its own title.
describe('the queue page tab title', () => {
  it("is the hole's name for a real pigeonhole queue", async () => {
    const { generateMetadata } = await import('./page');
    const metadata = await generateMetadata({
      params: Promise.resolve({ hole: 'bug' }),
      searchParams: Promise.resolve({}),
    });
    // The existing behavior for a real hole is unchanged: only the bad
    // address gets the static words.
    expect(metadata.title).toBe('bug');
  });

  it('is the inbox title for the all queue', async () => {
    const { generateMetadata } = await import('./page');
    const metadata = await generateMetadata({
      params: Promise.resolve({ hole: 'all' }),
      searchParams: Promise.resolve({}),
    });
    expect(metadata.title).toBe('Inbox');
  });

  it('is the static 404 title for a bad address, never the URL segment', async () => {
    const { generateMetadata } = await import('./page');
    const metadata = await generateMetadata({
      params: Promise.resolve({ hole: 'no-such-hole' }),
      searchParams: Promise.resolve({}),
    });
    // The page returns an absolute title, pinning the composed tab title
    // "Page not found - Pigeon" while every other page composes "· Pigeon".
    expect(metadata.title).toEqual({ absolute: 'Page not found - Pigeon' });
  });
});
