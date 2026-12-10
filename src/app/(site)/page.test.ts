/**
 * The home page's static markup after the open-source launch (P-1, P-7):
 * the hero, the Open source section, and the two free plans.
 */
import { createElement } from 'react';
import { prerender } from 'react-dom/static';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setRepoIsPublicForTests, setSelfHostedLandingForTests } from '@/env';

// connection() throws outside a request scope; the home page only reads
// the session cookie's presence, and the session module drags in
// better-auth at import time — neither is Next's business nor these
// tests'.
vi.mock('next/server', () => ({ connection: async () => {} }));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('@/auth/session', () => ({ hasSessionHeaders: async () => false }));
vi.mock('@/db', () => ({ getDb: vi.fn() }));

// The landing gate's redirect: recorded, not thrown, so the hosted render
// path keeps exercising the real component tree.
let redirectTarget: string | undefined;
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    redirectTarget = url;
    throw new Error(`redirect to ${url}`);
  },
}));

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

/**
 * The announcement bar's own markup, from its opening tag to the header.
 * Matched on the class token, not `class="site-announce"`, because the bar
 * carries `pg-on-ink` too and an exact-string match would silently miss it.
 */
function sliceBanner(html: string): string {
  const start = html.search(/class="[^"]*\bsite-announce\b/);
  if (start === -1) throw new Error('the announcement bar is not on the page');
  const end = html.indexOf('class="site-header"');
  if (end === -1) throw new Error('the header is not on the page');
  if (end < start) throw new Error('the announcement bar is not above the header');
  return html.slice(start, end);
}

/** The bar's visible text with the tags stripped, so the sentence reads as one. */
function textOf(markup: string): string {
  return markup
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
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

  it('announces the autonomous open-source product above the header', () => {
    // The very top of the page: the banner comes before the header, and the
    // header before the hero. Putting the bar back below the header — where it
    // used to sit — fails here.
    const banner = html.search(/class="[^"]*\bsite-announce\b/);
    const header = html.indexOf('class="site-header"');
    const hero = html.indexOf('class="site-hero"');
    expect(banner).toBeGreaterThan(-1);
    expect(header).toBeGreaterThan(-1);
    expect(hero).toBeGreaterThan(-1);
    expect(banner).toBeLessThan(header);
    expect(header).toBeLessThan(hero);
  });

  it('keeps the announcement to the one sentence, with its two words carrying the links', () => {
    // Read as text, the bar is the plain sentence: the links are inline words,
    // so nothing is duplicated into a separate link row.
    const banner = sliceBanner(html);
    expect(textOf(banner)).toContain(
      'Pigeon is an autonomous, open-source product, managed by Obvious.',
    );
    expect(banner).not.toContain('site-announce-slash');
    expect(banner).not.toContain('The source repository');
    expect(banner).not.toContain('What an autonomous product is');
  });

  it("links the sentence's own words to the explainer and to Obvious", () => {
    const banner = sliceBanner(html);
    // The anchor's text is exactly the sentence's word, and it is an inline
    // <a> — not a block or a list item.
    expect(banner).toMatch(
      /<a [^>]*href="https:\/\/obvious\.ai\/autonomous-faq"[^>]*>autonomous<\/a>/,
    );
    expect(banner).toMatch(/<a [^>]*href="https:\/\/obvious\.ai"[^>]*>Obvious<\/a>/);
    // No aria-label may overwrite the visible text as the accessible name.
    expect(banner).not.toMatch(/<a [^>]*href="https:\/\/obvious\.ai[^"]*"[^>]*aria-label/);
  });

  it('offers the new-issue form as the call to action', () => {
    const banner = sliceBanner(html);
    expect(banner).toMatch(
      /<a [^>]*href="https:\/\/github\.com\/obvious-labs\/pigeon\/issues\/new"[^>]*>Request features on Github<\/a>/,
    );
    // The label as the build owner wrote it: "Github", not "GitHub".
    expect(banner).not.toContain('GitHub');
  });

  it('gates every repository link except the announcement bar (gated until launch)', async () => {
    // The repo is private: the hero-side "Build a connector" link and the
    // "View on GitHub" button may not 404 for a signed-out visitor. The
    // announcement bar's new-issue call to action stays linked by
    // build-owner decision (SiteAnnouncement.tsx, #266/#275), so the bar is
    // sliced out here — by class token, since the bar carries pg-on-ink too.
    expect(html).not.toContain('View on GitHub');
    expect(html).not.toContain('Build a connector');
    const barStart = html.search(/class="[^"]*\bsite-announce\b/);
    const barEnd = html.indexOf('class="site-header"');
    expect(barStart).toBeGreaterThan(-1);
    expect(barEnd).toBeGreaterThan(barStart);
    const withoutBar = html.slice(0, barStart) + html.slice(barEnd);
    expect(withoutBar).not.toContain('github.com');
    setRepoIsPublicForTests('1');
    try {
      const publicHtml = await renderHomePage();
      expect(publicHtml).toContain('View on GitHub');
      expect(publicHtml).toContain('Build a connector');
    } finally {
      setRepoIsPublicForTests(undefined);
    }
  });

  it('renders the named marketing strings with curly apostrophes (launch-walk D4: Q-10)', () => {
    // Q-10: no straight U+0027 may reach the page as visible copy.
    expect(html).toContain('It’s pigeonholed');
    expect(html).toContain('You don’t lift a wing.');
    expect(html).toContain('Ami’s work is unlimited');
    expect(html).toContain('it’s hurting');
    expect(html).toContain('We’ll let you know when it’s fixed.');
    expect(html).toContain('Ami’s autonomy');
    expect(html).toContain('Ami’s work. We');
    expect(html).toContain('Can’t export since yesterday');
    for (const straight of [
      "It's pigeonholed",
      "don't lift a wing",
      "Ami's work",
      "it's hurting",
      "We'll let you know",
      "Ami's autonomy",
      "Can't export",
    ]) {
      expect(html).not.toContain(straight);
    }
  });

  it('carries no straight apostrophe in any rendered text node (Q-10 class fix)', () => {
    // Strip tags and entities, then look for a raw U+0027 between letters —
    // the class-level version of the row above, so a future copy edit cannot
    // quietly reintroduce a straight apostrophe.
    const text = html.replace(/<[^>]*>/g, ' ').replace(/&[a-z]+;|&#\d+;/g, ' ');
    expect(text.match(/[A-Za-z]'[A-Za-z]/) ?? []).toEqual([]);
  });
});

describe('the self-hosted landing gate (DB-5, D-06)', () => {
  it('redirects / to /sign-in when the deployment is a fork', async () => {
    setSelfHostedLandingForTests(true);
    try {
      await expect(renderHomePage()).rejects.toThrow();
      expect(redirectTarget).toBe('/sign-in');
    } finally {
      setSelfHostedLandingForTests(undefined);
    }
  });

  it('renders the marketing page when the widget key is set (hosted, unchanged)', async () => {
    setSelfHostedLandingForTests(false);
    try {
      const html = await renderHomePage();
      expect(html).toContain('The open-source shared inbox for software teams');
    } finally {
      setSelfHostedLandingForTests(undefined);
    }
  });
});
