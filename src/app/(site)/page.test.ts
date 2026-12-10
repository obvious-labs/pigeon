/**
 * The home page's static markup after the open-source launch (P-1, P-7):
 * the hero, the Open source section, and the two free plans.
 */
import { createElement } from 'react';
import { prerender } from 'react-dom/static';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setRepoIsPublicForTests } from '@/env';

// connection() throws outside a request scope; the home page only reads
// the session cookie's presence, and the session module drags in
// better-auth at import time — neither is Next's business nor these
// tests'.
vi.mock('next/server', () => ({ connection: async () => {} }));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('@/auth/session', () => ({ hasSessionHeaders: async () => false }));
vi.mock('@/db', () => ({ getDb: vi.fn() }));

async function renderHomePage(): Promise<string> {
  const { default: HomePage } = await import('./page');
  const { prelude } = await prerender(createElement(HomePage, {}));
  let html = '';
  const reader = prelude.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    html += new TextDecoder().decode(value);
  }
  return html;
}

/** The announcement bar's own markup, from its opening tag to the hero. */
function sliceBanner(html: string): string {
  const start = html.indexOf('class="site-announce"');
  if (start === -1) throw new Error('the announcement bar is not on the page');
  return html.slice(start, html.indexOf('class="site-hero"'));
}

describe('the home page after the open-source launch (P-1, P-7)', () => {
  let html: string;

  beforeEach(async () => {
    html = await renderHomePage();
  });

  it('calls Pigeon open source in the hero and offers both ways to run it', () => {
    expect(html).toContain('The open-source shared inbox for software teams');
    expect(html).toContain('Start free');
    expect(html).toMatch(/href="\/docs\/self-hosting"[^>]*>\s*Self-host it/);
  });

  it('prices Hosted and Self-hosted only, and no longer sells the Flock trial or Airforce', () => {
    expect(html).not.toContain('Airforce');
    for (const plan of ['Hosted', 'Self-hosted']) {
      expect(html).toContain(`>${plan}</h3>`);
    }
    expect(html).toContain('Unlimited with your own AI key');
    expect(html).not.toContain('Try Flock free for 14 days');
    expect(html).not.toContain('per seat, monthly');
  });

  it('replaces the team section with the open-source section', () => {
    expect(html).toContain('id="open-source"');
    expect(html).not.toContain('Five people in Brooklyn');
  });

  it('announces the autonomous open-source product between the header and the hero', () => {
    expect(html).toContain('Pigeon is an autonomous, open-source product, managed by Obvious.');
    // Above the hero, below the header: the banner is the first thing the page
    // says after the brand.
    const banner = html.indexOf('Pigeon is an autonomous, open-source product');
    expect(banner).toBeGreaterThan(html.indexOf('class="site-header"'));
    expect(banner).toBeLessThan(html.indexOf('class="site-hero"'));
  });

  it('links the announcement to Obvious, the repository, and the explainer', () => {
    // Sliced to the banner: both the repository and obvious.ai already appear
    // elsewhere on the page, so a page-wide toContain would pass with the
    // banner's own links deleted.
    const banner = sliceBanner(html);
    expect(banner).toContain('>Obvious</a>');
    expect(banner).toContain('>The source repository</a>');
    expect(banner).toContain('>What an autonomous product is</a>');
    for (const href of [
      'href="https://obvious.ai"',
      'href="https://github.com/obvious-labs/pigeon"',
      'href="https://obvious.ai/autonomous-faq"',
    ]) {
      expect(banner).toContain(href);
    }
  });

  it('gates every repository link except the banner (gated until launch)', async () => {
    // The repo is private: the hero-side "Build a connector" link and the
    // "View on GitHub" button may not 404 for a signed-out visitor. The
    // banner's repository link stays linked by build-owner decision
    // (SiteAnnouncement.tsx, #266), so the banner is sliced out here.
    expect(html).not.toContain('View on GitHub');
    expect(html).not.toContain('Build a connector');
    const withoutBanner =
      html.slice(0, html.indexOf('class="site-announce"')) +
      html.slice(html.indexOf('class="site-hero"'));
    expect(withoutBanner).not.toContain('github.com');
    setRepoIsPublicForTests('1');
    try {
      const publicHtml = await renderHomePage();
      expect(publicHtml).toContain('View on GitHub');
      expect(publicHtml).toContain('Build a connector');
    } finally {
      setRepoIsPublicForTests(undefined);
    }
  });
});
