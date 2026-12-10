/**
 * The public docs route (P-8: every link goes somewhere real). Pins what the
 * brief asks the site to guarantee: slug routing, the allowlist (a decision
 * record's URL 404s), the sidebar generated from docs/README.md, and the
 * Edit on GitHub link's path.
 */
import { createElement } from 'react';
import { prerender } from 'react-dom/static';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The route's 404 path: Next's notFound() throws outside a render, so the
// tests catch the sentinel it is mocked with.
const notFoundSentinel = new Error('not-found-sentinel');
vi.mock('next/navigation', () => ({ notFound: () => {
  throw notFoundSentinel;
} }));

// The site footer's health probe needs a request scope; the home page's
// tests established the same mocks (see page.test.ts).
vi.mock('next/server', () => ({ connection: async () => {} }));
vi.mock('@/db', () => ({ getDb: vi.fn() }));

import { DOCS_PAGES, DOCS_SIDEBAR } from '../_content';
import { DOCS_GITHUB_EDIT_BASE } from '../../docs/_allowlist';
import DocsRoute from './page';

async function renderDocsPage(slug: string[]): Promise<string> {
  const { prelude } = await prerender(createElement(DocsRoute, { params: Promise.resolve({ slug }) }));
  let html = '';
  const reader = prelude.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    html += new TextDecoder().decode(value);
  }
  return html;
}

describe('the docs route', () => {
  let html: string;

  describe('slug routing', () => {
    it('renders the index at /docs and nested pages by their slug', async () => {
      const index = await renderDocsPage([]);
      expect(index).toContain('Pigeon documentation');

      html = await renderDocsPage(['getting-started']);
      expect(html).toContain('Getting started');

      html = await renderDocsPage(['guides', 'adding-a-connector']);
      expect(html).toContain('Adding a connector');
    });

    it('404s a slug no generated page carries', async () => {
      await expect(renderDocsPage(['no-such-page'])).rejects.toThrow(notFoundSentinel.message);
      await expect(renderDocsPage(['guides', 'no-such-page'])).rejects.toThrow(notFoundSentinel.message);
    });
  });

  describe('the allowlist', () => {
    it('renders only the allowlisted pages, and no internal ones', () => {
      const slugs = DOCS_PAGES.map((page) => page.slug.join('/'));
      expect(slugs).toEqual(['', 'getting-started', 'architecture', 'self-hosting', 'guides/adding-a-connector']);
    });

    it('never emits a decision record or build notes as a page', () => {
      for (const page of DOCS_PAGES) {
        expect(page.slug[0]).not.toBe('decisions');
        expect(page.slug[0]).not.toBe('BUILD-NOTES');
        expect(page.repoPath).not.toContain('bug-reports');
      }
    });

    it('404s a decision record on the site', async () => {
      await expect(renderDocsPage(['decisions', '0024-public-site-docs-renderer'])).rejects.toThrow(
        notFoundSentinel.message,
      );
    });
  });

  describe('the sidebar generated from docs/README.md', () => {
    beforeEach(async () => {
      html = await renderDocsPage(['getting-started']);
    });

    it('carries the README sections in order with their entries', () => {
      expect(html).toContain('Start here');
      expect(html).toContain('Guides');
      expect(html).toContain('Reference');
      expect(html).toContain('Adding a connector');
      expect(html).toContain('Self-hosting');
    });

    it('marks the current page and links off-site entries to GitHub', () => {
      expect(html).toContain('aria-current="page"');
      expect(html).toContain('/docs/getting-started');
      // README entries whose target is not on the site read on GitHub.
      expect(html).toContain('https://github.com/obvious-labs/pigeon/blob/main/CONTRIBUTING.md');
    });

    it('never links a sidebar entry at a docs page that does not exist', () => {
      for (const section of DOCS_SIDEBAR) {
        for (const entry of section.entries) {
          if (entry.onSite) {
            expect(DOCS_PAGES.some((page) => page.slug.join('/') === entry.slug.join('/'))).toBe(true);
          } else {
            expect(entry.href.startsWith('https://github.com/')).toBe(true);
          }
        }
      }
    });
  });

  describe('the Edit on GitHub link', () => {
    it('points every page at its own file in the repository, on disk', () => {
      for (const page of DOCS_PAGES) {
        expect(`${DOCS_GITHUB_EDIT_BASE}${page.repoPath}`).toBe(
          `https://github.com/obvious-labs/pigeon/blob/main/${page.repoPath}`,
        );
        expect(existsSync(path.join(process.cwd(), page.repoPath))).toBe(true);
      }
    });

    it('renders the link on every docs page', async () => {
      for (const page of DOCS_PAGES) {
        html = await renderDocsPage(page.slug);
        expect(html).toContain(`${DOCS_GITHUB_EDIT_BASE}${page.repoPath}`);
        expect(html).toContain('Edit on GitHub');
      }
    });
  });
});
