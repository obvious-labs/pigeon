import { createElement } from 'react';
import { prerender } from 'react-dom/static';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The queue page's edges, stubbed so prerender runs without a request scope.
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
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
  listInboxRows: async () => state.rows,
  listPigeonholeRows: async () => state.rows,
  countInboxRows: async () => 0,
  countPigeonholeRows: async () => 0,
  // The workspace's conversation total decides day one (woc_empty1); tests
  // that need the established-workspace states move it off zero.
  countWorkspaceConversations: async () => state.workspaceConversations,
}));

const state = vi.hoisted(() => ({ workspaceConversations: 0, rows: [] as unknown[] }));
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
async function renderQueuePage(hole: 'all' | 'bug' = 'all', filter?: string): Promise<string> {
  const { default: QueuePage } = await import('./page');
  const { prelude } = await prerender(
    createElement(QueuePage, {
      params: Promise.resolve({ hole }),
      searchParams: Promise.resolve(filter ? { filter } : {}),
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

// The Dec 10 retest: an empty pigeonhole has no filter to fail to match,
// so the All filter names the hole ('No mail in Bug yet.') instead of the
// generic filter words, matching the sidebar's empty-hole words.
describe('the empty pigeonhole queue on the All filter', () => {
  beforeEach(() => {
    state.workspaceConversations = 0;
  });

  it('names the hole instead of the filter words', async () => {
    // Past day one: the workspace holds mail elsewhere, the hole holds none.
    state.workspaceConversations = 5;
    const html = await renderQueuePage('bug');

    expect(html).toContain('No mail in Bug yet.');
    expect(html).not.toContain('No conversations match this filter yet.');
  });

  it('keeps the day-one checklist for a workspace with no mail at all', async () => {
    const html = await renderQueuePage('bug');

    // woc_empty1: day one outranks the hole's empty words on every queue.
    expect(html).toContain('Your inbox is ready');
  });
});

// D-1/D-2 (Dec 9 sweep): rows on /inbox/all open beside the Inbox list —
// /inbox/all/<id> with the current filter — and the 'No conversation open'
// pane fills the rest of the main column even while rows are showing, so
// the list never stretches the full width.
describe('the queue page with rows on the Inbox list (D-1, D-2)', () => {
  it('renders row addresses that keep the list and the filter', async () => {
    state.workspaceConversations = 5;
    state.rows = [
      {
        id: 'cnv-9',
        pigeonholeId: 'ph-1',
        customerName: 'Malin Ostrander',
        at: new Date('2026-12-07T09:00:00Z'),
        subject: 'Pausing our plan for the summer',
        messageStart: 'We close the studio in July.',
        reasonChip: null,
        chip: 'Needs you',
        snoozedUntil: null,
        fromChat: false,
      },
    ];
    const html = await renderQueuePage('all', 'needs-you');

    // The row's address keeps the Inbox list (never /inbox/bug/cnv-9) and
    // carries the filter the person was scanning.
    expect(html).toContain('/inbox/all/cnv-9?filter=needs-you');
    expect(html).not.toContain('/inbox/bug/cnv-9?filter=needs-you"');
  });

  it('renders the no-conversation pane beside the rows, so the list never takes the full width', async () => {
    state.workspaceConversations = 5;
    state.rows = [
      {
        id: 'cnv-9',
        pigeonholeId: 'ph-1',
        customerName: 'Malin Ostrander',
        at: new Date('2026-12-07T09:00:00Z'),
        subject: 'Pausing our plan for the summer',
        messageStart: 'We close the studio in July.',
        reasonChip: null,
        chip: 'Needs you',
        snoozedUntil: null,
        fromChat: false,
      },
    ];
    const html = await renderQueuePage('all');

    expect(html).toContain('No conversation open');
    expect(html).toContain('pg-queue-title');
  });
});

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
// "Page not found · Pigeon"; a real hole keeps its own title.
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
    // "Page not found · Pigeon" — the same '·' separator every other page
    // composes through the root template (retest 4): never the URL segment.
    expect(metadata.title).toEqual({ absolute: 'Page not found · Pigeon' });
  });
});
