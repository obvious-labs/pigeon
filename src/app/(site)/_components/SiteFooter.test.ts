import { createElement } from 'react';
import { prerender } from 'react-dom/static';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { SiteFooter } from './SiteFooter';
import { getDb } from '@/db';
import { setRepoIsPublicForTests } from '@/env';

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

/**
 * The .site-wordmark-giant rule block from site.css, braces included. The
 * stylesheet is the source of truth for the wordmark's non-interactivity.
 */
function wordmarkRule(): string {
  const css = readFileSync(path.join(import.meta.dirname, '..', 'site.css'), 'utf8');
  const start = css.indexOf('.site-wordmark-giant {');
  expect(start, '.site-wordmark-giant rule missing from site.css').toBeGreaterThan(-1);
  const end = css.indexOf('}', start);
  return css.slice(start, end + 1);
}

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

describe('the giant wordmark', () => {
  // No e2e/browser harness exists (unit + PGlite only, per AGENTS.md), so the
  // click-through regression is guarded here: the wordmark is aria-hidden
  // decoration whose glyph box (line-height 0.72) rises above its layout box
  // and overlaps the facts row; without pointer-events: none it swallows the
  // Privacy/Terms clicks. Verified in a real browser on the PR preview.
  it('never captures input (pointer-events: none)', () => {
    expect(wordmarkRule()).toContain('pointer-events: none');
  });
});

describe('SiteFooter GitHub link', () => {
  afterEach(() => {
    setRepoIsPublicForTests(undefined);
  });

  it('renders in both variants only while the repository is public', async () => {
    stubDb(() => Promise.resolve([{ '1': 1 }]));
    // Private until launch: no GitHub link may 404 for a signed-out visitor.
    for (const variant of ['home', 'doc'] as const) {
      const privateHtml = await renderFooter({ variant });
      expect(privateHtml).not.toContain('https://github.com/obvious-labs/pigeon');
    }
    setRepoIsPublicForTests('1');
    for (const variant of ['home', 'doc'] as const) {
      const publicHtml = await renderFooter({ variant });
      expect(publicHtml).toContain('https://github.com/obvious-labs/pigeon');
    }
  });
});

describe('SiteFooter license fact (launch-walk D1)', () => {
  beforeEach(() => {
    stubDb(() => Promise.resolve([{ '1': 1 }]));
  });
  afterEach(() => {
    setRepoIsPublicForTests(undefined);
  });

  it('names AGPL-3.0, links the canonical license text, and states inbound = outbound', async () => {
    // The launch walk found no license mention anywhere on the home page.
    // The words match the README's License section and decision 0024.
    const html = await renderFooter({ variant: 'home' });
    expect(html).toContain('Licensed AGPL-3.0. Contributions are inbound = outbound.');
    expect(html).toMatch(
      /<a href="https:\/\/www\.gnu\.org\/licenses\/agpl-3\.0\.txt">AGPL-3\.0<\/a>/,
    );
  });

  it('links the license text even while the repository is private', async () => {
    // gnu.org is canonical and always readable: the license link is not a
    // repository link and is never gated.
    setRepoIsPublicForTests(undefined);
    const html = await renderFooter({ variant: 'home' });
    expect(html).toContain('https://www.gnu.org/licenses/agpl-3.0.txt');
  });
});
