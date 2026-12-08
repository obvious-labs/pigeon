import { createElement } from 'react';
import { prerender } from 'react-dom/static';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SiteFooter } from './SiteFooter';
import { getDb } from '@/db';

// connection() throws outside a request scope; the footer's dynamic opt-in
// is Next's business, not what these tests prove.
vi.mock('next/server', () => ({ connection: async () => {} }));
vi.mock('@/db', () => ({ getDb: vi.fn() }));

/**
 * Renders the footer through React's static prerender, which awaits async
 * server components (renderToStaticMarkup cannot). Returns the HTML string.
 */
async function renderFooter(props: { variant: 'home' | 'doc'; signedIn?: boolean }) {
  const { prelude } = await prerender(createElement(SiteFooter, props));
  let html = '';
  const reader = prelude.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    html += new TextDecoder().decode(value);
  }
  return html;
}

/** A stub connection whose execute answers or throws, per test. */
function stubDb(behavior: () => Promise<unknown>) {
  vi.mocked(getDb).mockReturnValue({
    execute: behavior,
  } as unknown as ReturnType<typeof getDb>);
}

afterEach(() => {
  vi.mocked(getDb).mockReset();
  vi.restoreAllMocks();
});

describe('SiteFooter status line', () => {
  it('the home variant shows the prototype words with the ok state when the check passes', async () => {
    stubDb(() => Promise.resolve([{ '1': 1 }]));
    const html = await renderFooter({ variant: 'home' });
    expect(html).toContain('All birds flying');
    expect(html).toContain('data-status="ok"');
    expect(html).not.toContain('Status check failing');
  });

  it('the doc variant shows the prototype words with the ok state when the check passes', async () => {
    stubDb(() => Promise.resolve([{ '1': 1 }]));
    const html = await renderFooter({ variant: 'doc' });
    expect(html).toContain('All birds flying');
    expect(html).toContain('data-status="ok"');
  });

  it('the home variant shows the honest fallback when the check fails', async () => {
    stubDb(() => Promise.reject(new Error('connection refused')));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const html = await renderFooter({ variant: 'home' });
    expect(html).toContain('Status check failing');
    expect(html).toContain('data-status="down"');
    expect(html).not.toContain('All birds flying');
  });

  it('the doc variant shows the honest fallback when the check fails', async () => {
    stubDb(() => Promise.reject(new Error('connection refused')));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const html = await renderFooter({ variant: 'doc' });
    expect(html).toContain('Status check failing');
    expect(html).toContain('data-status="down"');
  });
});
