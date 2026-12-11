/**
 * The public docs route (P-8: every link goes somewhere real). Pins what the
 * brief asks the site to guarantee: slug routing, the allowlist (a decision
 * record's URL 404s), the sidebar generated from docs/README.md, and the
 * Edit on GitHub link's path.
 */
import { createElement } from 'react';
import { prerender } from 'react-dom/static';
import { existsSync, readFileSync } from 'node:fs';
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
import { setRepoIsPublicForTests } from '@/env';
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

      html = await renderDocsPage(['reporting-a-bug']);
      expect(html).toContain('Reporting a bug');
    });

    it('404s a slug no generated page carries', async () => {
      await expect(renderDocsPage(['no-such-page'])).rejects.toThrow(notFoundSentinel.message);
      await expect(renderDocsPage(['guides', 'no-such-page'])).rejects.toThrow(notFoundSentinel.message);
    });
  });

  describe('the allowlist', () => {
    it('renders only the allowlisted pages, and no internal ones', () => {
      const slugs = DOCS_PAGES.map((page) => page.slug.join('/'));
      expect(slugs).toEqual([
        '',
        'getting-started',
        'architecture',
        'self-hosting',
        'guides/adding-a-connector',
        'reporting-a-bug',
        'build-lessons',
      ]);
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

    it('carries the README sections in order with their entries', async () => {
      // The full structure is pinned with the repo public (the flag set):
      // private rendering is the gating tests' subject below.
      setRepoIsPublicForTests('1');
      try {
        html = await renderDocsPage(['getting-started']);
      } finally {
        setRepoIsPublicForTests(undefined);
      }
      expect(html).toContain('Start here');
      expect(html).toContain('Guides');
      expect(html).toContain('Reference');
      expect(html).toContain('Adding a connector');
      expect(html).toContain('Self-hosting');
    });

    it('marks the current page and carries no GitHub link while the repo is private', () => {
      expect(html).toContain('aria-current="page"');
      expect(html).toContain('/docs/getting-started');
      // The repo is private until launch: off-site entries (CONTRIBUTING,
      // the decision records) are gated and render no 404 for a visitor.
      expect(html).not.toContain('https://github.com/');
    });

    it('shows the off-site GitHub entries once the repository is public', async () => {
      setRepoIsPublicForTests('1');
      try {
        const publicHtml = await renderDocsPage(['getting-started']);
        expect(publicHtml).toContain(
          'https://github.com/obvious-labs/pigeon/blob/main/CONTRIBUTING.md',
        );
      } finally {
        setRepoIsPublicForTests(undefined);
      }
    });

    it('never renders the removed BUILD-NOTES page or links it', async () => {
      const index = await renderDocsPage([]);
      expect(index).not.toContain('BUILD-NOTES');
      for (const section of DOCS_SIDEBAR) {
        for (const entry of section.entries) {
          expect(entry.href).not.toContain('BUILD-NOTES');
        }
      }
    });

    it('points the acceptance-criteria entry at docs/product on GitHub', () => {
      const acceptance = DOCS_SIDEBAR
        .flatMap((section) => section.entries)
        .find((entry) => entry.title === 'Acceptance criteria');
      expect(acceptance?.href).toBe(
        'https://github.com/obvious-labs/pigeon/blob/main/docs/product/acceptance-criteria.md',
      );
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

    it('renders only while the repository is public', async () => {
      for (const page of DOCS_PAGES) {
        html = await renderDocsPage(page.slug);
        expect(html).not.toContain('Edit on GitHub');
      }
      setRepoIsPublicForTests('1');
      try {
        for (const page of DOCS_PAGES) {
          html = await renderDocsPage(page.slug);
          expect(html).toContain(`${DOCS_GITHUB_EDIT_BASE}${page.repoPath}`);
          expect(html).toContain('Edit on GitHub');
        }
      } finally {
        setRepoIsPublicForTests(undefined);
      }
    });
  });

  describe('the launch-walk drift fixes (D2, D3, D4-docs, D5)', () => {
    it('renders build-lessons on the site (D2: it was missing from the allowlist)', async () => {
      const lessons = await renderDocsPage(['build-lessons']);
      expect(lessons).toContain('Build lessons that outlast the build diary');
      const entry = DOCS_SIDEBAR
        .flatMap((section) => section.entries)
        .find((entry) => entry.title === 'Build lessons');
      expect(entry?.onSite).toBe(true);
      expect(entry?.href).toBe('/docs/build-lessons');
    });

    it('renders no HTML comment as content on any page (D3)', async () => {
      for (const page of DOCS_PAGES) {
        const pageHtml = await renderDocsPage(page.slug);
        expect(pageHtml).not.toContain('<!--');
      }
      // The exact comment the launch walk caught, never again visible.
      const gettingStarted = await renderDocsPage(['getting-started']);
      expect(gettingStarted).not.toMatch(/TODO.{0,4}open-source/);
    });

    it('renders the connector guide asking-first section and the code factory link (Q-5)', async () => {
      // Repo links render only while the repository is public.
      setRepoIsPublicForTests('1');
      try {
        const guide = await renderDocsPage(['guides', 'adding-a-connector']);
        expect(guide).toContain('You may not need to build it yourself');
        expect(guide).toContain('https://github.com/obvious-labs/pigeon/issues');
        expect(guide).toContain('https://www.obvious.ai');
        expect(guide).toContain('Obvious’ code factory');
        expect(guide).toContain('https://join.slack.com/t/pigeon-sev1138/shared_invite/zt-4hqsuck2e-ghvdCD5bSdgm6JJaKeuT~A');
        expect(guide).toContain('Join the Pigeon Slack');
        expect(guide).toContain('The path every connector call takes');
      } finally {
        setRepoIsPublicForTests(undefined);
      }
    });

    it('renders the bug-reporting page with what to include and how a fix lands', async () => {
      setRepoIsPublicForTests('1');
      try {
        const bugPage = await renderDocsPage(['reporting-a-bug']);
        expect(bugPage).toContain('What you expected');
        expect(bugPage).toContain('What happened instead');
        expect(bugPage).toContain('Steps to reproduce');
        expect(bugPage).toContain('https://github.com/obvious-labs/pigeon/issues');
        expect(bugPage).toContain('https://www.obvious.ai');
        expect(bugPage).toContain('auto-build');
        expect(bugPage).toContain('https://join.slack.com/t/pigeon-sev1138/shared_invite/zt-4hqsuck2e-ghvdCD5bSdgm6JJaKeuT~A');
        expect(bugPage).toContain('Join the Pigeon Slack community');
      } finally {
        setRepoIsPublicForTests(undefined);
      }
    });

    it('renders doc prose apostrophes curly (D4: Q-10)', async () => {
      // The four phrases the launch walk named, exactly as the docs write
      // them — curly in the rendered HTML, never straight.
      const gettingStarted = await renderDocsPage(['getting-started']);
      expect(gettingStarted).toContain('won’t need an account');
      expect(gettingStarted).toContain('project’s Neon integration');
      expect(gettingStarted).toContain('Ami’s drafts');
      expect(gettingStarted).toContain('don’t need your Postgres');
      expect(gettingStarted).not.toContain('won\'t need an account');
      expect(gettingStarted).not.toContain('project\'s Neon integration');
    });

    it('makes every scrollable region keyboard focusable (D5: scrollable-region-focusable)', async () => {
      // Code blocks are the only scrollable regions: tables wrap and stack
      // instead of scrolling, so they take no tab stop.
      for (const page of DOCS_PAGES) {
        const pageHtml = await renderDocsPage(page.slug);
        const pres = page.blocks.filter((b) => b.kind === 'code').length;
        const focusable = pageHtml.match(/tabindex="0"/g)?.length ?? 0;
        expect(focusable, page.repoPath).toBe(pres);
      }
    });

    it('gives in-prose links an affordance beyond color (D5: link-in-text-block)', async () => {
      const pageHtml = await renderDocsPage(['getting-started']);
      expect(pageHtml).toContain('class="docs-link"');
      // The rule lives in site.css, read as text like the wordmark test does:
      // a dotted underline separates the link from the sentence around it.
      const css = readFileSync(path.join(process.cwd(), 'src/app/(site)/site.css'), 'utf8');
      const linkRule = css.match(/\.docs-link \{[^}]*\}/);
      expect(linkRule).toBeTruthy();
      expect(linkRule![0]).toContain('text-decoration: underline dotted');
    });

    it('gives docs-em spans an italic style of their own (D4: emphasis)', async () => {
      // The class lands on a <span>, which has no browser default, so the
      // rule must exist in site.css — including when the span also carries
      // docs-strong (a *emphasis* inside a bold run), which sets no
      // font-style and therefore cannot override it.
      const buildLessons = await renderDocsPage(['build-lessons']);
      expect(buildLessons).toContain('class="docs-strong docs-em"');
      const css = readFileSync(path.join(process.cwd(), 'src/app/(site)/site.css'), 'utf8');
      const emRule = css.match(/\.docs-em \{[^}]*\}/);
      expect(emRule).toBeTruthy();
      expect(emRule![0]).toContain('font-style: italic');
    });
  });

  describe('the docs review (copyable code, stacking tables, Vercel deploy)', () => {
  it('gives the docs landing page its own place in the sidebar', async () => {
    const landing = await renderDocsPage([]);
    expect(landing).toMatch(/<a aria-current="page" class="docs-nav-link" href="\/docs">Overview<\/a>/);
    const other = await renderDocsPage(['architecture']);
    expect(other).toMatch(/<a class="docs-nav-link" href="\/docs">Overview<\/a>/);
  });

    it('gives every code block a Copy button', async () => {
      for (const page of DOCS_PAGES) {
        const pageHtml = await renderDocsPage(page.slug);
        const pres = page.blocks.filter((b) => b.kind === 'code').length;
        expect(pageHtml.match(/class="docs-copy"/g)?.length ?? 0, page.repoPath).toBe(pres);
      }
    });

    it('labels every table cell with its column so rows can stack on a phone', async () => {
      const pageHtml = await renderDocsPage(['self-hosting']);
      expect(pageHtml).toContain('data-label="Variable"');
      expect(pageHtml).toContain('data-label="What it is for"');
      const css = readFileSync(path.join(process.cwd(), 'src/app/(site)/site.css'), 'utf8');
      expect(css).toContain('content: attr(data-label)');
      // No docs table scrolls sideways any more.
      expect(css.match(/\.docs-table \{[^}]*\}/)![0]).not.toContain('overflow-x');
    });

    it('renders the Deploy with Vercel badge as a working link, never as raw text', async () => {
      const { deployButtonUrl } = await import('@/core/shared/deploy-button');
      // Self-hosting carries it twice; getting started opens with it, since
      // the button is the easiest way in.
      const pages = DOCS_PAGES.filter((p) =>
        ['docs/self-hosting.md', 'docs/getting-started.md'].includes(p.repoPath),
      );
      const badges = pages.flatMap((page) =>
        page.blocks.flatMap((block) =>
          block.kind === 'paragraph'
            ? block.spans.filter((span) => span.kind === 'image' && span.href !== undefined)
            : [],
        ),
      );
      expect(badges.length).toBe(3);
      for (const badge of badges) {
        expect(badge).toMatchObject({
          src: 'https://vercel.com/button',
          alt: 'Deploy with Vercel',
          href: deployButtonUrl(),
        });
      }
      const pageHtml = await renderDocsPage(['self-hosting']);
      expect(pageHtml).toMatch(/class="pg-btn[^"]*site-deploy docs-deploy"/);
      expect(pageHtml).toContain('Deploy with Vercel</a>');
      expect(pageHtml).not.toContain('Project%20Settings');
      expect(pageHtml).not.toContain('](');
    });

    it('keeps internal records out of the public pages', async () => {
      for (const page of DOCS_PAGES) {
        const pageHtml = await renderDocsPage(page.slug);
        expect(pageHtml, page.repoPath).not.toContain('Where decisions are recorded');
        expect(pageHtml, page.repoPath).not.toMatch(/decision \d{4}/);
        expect(pageHtml, page.repoPath).not.toMatch(/decision records?/i);
        expect(pageHtml.toLowerCase(), page.repoPath).not.toMatch(/test[- ]mode/);
      }
    });

    it('draws each diagram as a figure served from public/, with its animation intact', async () => {
      const pageHtml = await renderDocsPage(['architecture']);
      const sources = [...pageHtml.matchAll(/class="docs-figure-img"[^>]*src="([^"]+)"/g)].map(
        (match) => match[1]!,
      );
      expect(sources).toEqual([
        '/docs-diagrams/layers.svg',
        '/docs-diagrams/conversation-path.svg',
        '/docs-diagrams/six-conditions.svg',
        '/docs-diagrams/handoff.svg',
        '/docs-diagrams/connectors-architecture.svg',
      ]);
      expect(pageHtml).toContain('class="docs-figure-caption"');
      for (const source of new Set(sources)) {
        const svg = readFileSync(path.join(process.cwd(), 'public', source), 'utf8');
        // Public diagrams carry no criterion ids and no em dashes.
        expect(svg, source).not.toMatch(/\b[A-Z]{1,2}-\d+\b/);
        expect(svg, source).not.toContain('\u2014');
      }
      const hero = readFileSync(
        path.join(process.cwd(), 'public/docs-diagrams/conversation-path.svg'),
        'utf8',
      );
      expect(hero).toContain('@keyframes pv-pk-send');
      expect(hero).toContain('prefers-reduced-motion:no-preference');
    });
  });
});
