/**
 * The home page's static markup after the open-source launch (P-1, P-7):
 * the hero, the Open source section, and the two free plans.
 */
import { createElement } from 'react';
import { prerender } from 'react-dom/static';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setRepoIsPublicForTests, setSelfHostedLandingForTests } from '@/env';
import { modelDisplayName, hostedModelId } from '@/core/shared/gateway-model';
import { ALL_QUESTIONS } from './questions';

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
    // Deploy with Vercel is the second button; self-hosting is a quiet link.
    const hero = html.slice(html.indexOf('site-hero-copy'), html.indexOf('site-hero-screen'));
    expect(hero).toMatch(
      /href="https:\/\/vercel\.com\/new\/clone\?[^"]*"[^>]*>.*Deploy with Vercel/s,
    );
    expect(hero).toMatch(/href="\/docs\/self-hosting"[^>]*>Or self-host it/);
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

  it('asks for changes on GitHub only once the repository is public', async () => {
    // The one call to action opens a new issue. While the repository is
    // private it is not rendered, so no visitor is sent to a 404.
    const privateBanner = sliceBanner(html);
    expect(privateBanner).not.toContain('site-announce-cta');
    expect(privateBanner).not.toContain('github.com');
    setRepoIsPublicForTests('1');
    try {
      const banner = sliceBanner(await renderHomePage());
      expect(banner).toMatch(
        /<a [^>]*href="[^"]*\/issues\/new"[^>]*>Request changes on GitHub<\/a>/,
      );
    } finally {
      setRepoIsPublicForTests(undefined);
    }
  });

  it('shows the live interface, not screenshots, in the hero, Flocks and Ami sections', () => {
    for (const screen of ['inbox-hero', 'flock']) {
      expect(html).toContain(`src="/site/ui/${screen}.html"`);
    }
    expect(html).not.toMatch(/screen-[a-z-]+\.png/);
    // A picture of the app: each frame is inert, and its wrapper says what
    // it shows, for people who cannot see it.
    const frames = html.match(/<iframe[^>]*>/g) ?? [];
    expect(frames).toHaveLength(2);
    for (const frame of frames) {
      expect(frame).toContain('inert');
      expect(frame).toMatch(/title="[^"]{40,}"/);
    }
    expect(
      html.match(/role="img" aria-label="[^"]{40,}"|aria-label="[^"]{40,}"[^>]*role="img"/g),
    ).toHaveLength(2);
    // The drawn collage it replaces is gone.
    expect(html).not.toContain('site-wall');
  });

  it('builds Ami’s log and tool chips from real components, not a picture', () => {
    const ami = html.slice(html.indexOf('id="ami"'), html.indexOf('id="connectors"'));
    expect(ami).not.toContain('<iframe');
    expect(ami).toContain('What Ami did this morning');
    expect(ami).toContain('Shooed 11 cold sales pitches');
    // Each tool is a button that says what Ami checks there.
    expect(ami.match(/<button[^>]*class="site-ami-pill"/g)).toHaveLength(7);
    // What Ami found there shows inside the panel the chips change.
    const panel = ami.slice(ami.indexOf('site-ami-next'), ami.indexOf('site-ami-log'));
    expect(panel).toContain('Ami checks');
    expect(panel).toContain('Two charges of $58.00 on Nov 3');
  });

  it('marks unbuilt connectors with a quiet label beside the name, not a pill', () => {
    expect(html.match(/class="pg-tile-soon">Coming soon</g)).toHaveLength(2);
    expect(html).not.toMatch(/pg-chip[^"]*"[^>]*>Coming soon/);
  });

  it('leads with the plain headline and keeps the bird jokes out of the working copy', () => {
    expect(textOf(html)).toContain(
      'The best (and quirkiest) way to manage support for small teams.',
    );
    for (const gone of [
      'finds its way',
      'rooftop full of birds',
      'four flaps',
      'lift a wing',
      'give or take a feather',
      'per my last email',
      'secrets in the coop',
      'Cheaper than breadcrumbs',
    ]) {
      expect(html).not.toContain(gone);
    }
  });

  it('gates every repository link except the announcement bar (gated until launch)', async () => {
    // The repo is private: the hero-side "Build a connector" link and the
    // "View on GitHub" button may not 404 for a signed-out visitor. The
    // announcement bar no longer links to the repository, but it is still
    // sliced out here (by class token, since the bar carries pg-on-ink too)
    // so this test keeps checking the page body on its own.
    expect(html).not.toContain('View on GitHub');
    expect(html).not.toContain('Build a connector');
    const barStart = html.search(/class="[^"]*\bsite-announce\b/);
    const barEnd = html.indexOf('class="site-header"');
    expect(barStart).toBeGreaterThan(-1);
    expect(barEnd).toBeGreaterThan(barStart);
    const withoutBar = html.slice(0, barStart) + html.slice(barEnd);
    // The Deploy with Vercel button names the repository inside Vercel's
    // own address; it is the one place the repository appears before launch.
    expect(withoutBar.replace(/href="https:\/\/vercel\.com\/new\/clone[^"]*"/g, '')).not.toContain(
      'github.com',
    );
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
    expect(html).toContain('It’s sorted');
    expect(html).toContain('Ami’s work is unlimited');
    expect(html).toContain('it’s hurting');
    expect(html).toContain('We’ll let you know when it’s fixed.');
    expect(html).toContain('Ami’s autonomy');
    expect(html).toContain('Ami’s work. We');
    for (const straight of [
      "It's sorted",
      "Ami's work",
      "it's hurting",
      "We'll let you know",
      "Ami's autonomy",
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

describe('the Questions section (the owner Dec 10 spec)', () => {
  let html: string;

  beforeEach(async () => {
    html = await renderHomePage();
  });

  it('renders every question in order as native disclosures, closed by default', () => {
    const sectionStart = html.indexOf('id="questions"');
    expect(sectionStart).toBeGreaterThan(-1);
    const section = html.slice(sectionStart, html.indexOf('</section>', sectionStart));
    for (const item of ALL_QUESTIONS) {
      expect(section).toContain(item.question);
    }
    // Native details elements, none open: nothing auto-opens.
    const details = section.match(/<details/g) ?? [];
    expect(details.length).toBe(ALL_QUESTIONS.length);
    expect(section.match(/<details[^>]*open/g) ?? []).toEqual([]);
    // The section follows Pricing in the document.
    expect(html.indexOf('id="pricing"')).toBeLessThan(sectionStart);
  });

  it('emits FAQPage structured data from the same list', () => {
    const match = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s);
    expect(match).not.toBeNull();
    const data = JSON.parse(match![1]!) as {
      '@type': string;
      mainEntity: { '@type': string; name: string; acceptedAnswer: { text: string } }[];
    };
    expect(data['@type']).toBe('FAQPage');
    expect(data.mainEntity.map((q) => q.name)).toEqual(ALL_QUESTIONS.map((q) => q.question));
    expect(data.mainEntity.map((q) => q.acceptedAnswer.text)).toEqual(
      ALL_QUESTIONS.map((q) => q.answer),
    );
  });

  it('names the model on the Hosted card from the gateway config, not a typed string', () => {
    // The test runs without AI_GATEWAY_MODEL set, so the page names the
    // default; the mapping functions are the same source the page reads.
    const expected = modelDisplayName(hostedModelId(undefined));
    expect(html).toContain(`Ami runs on ${expected}`);
    // The Good to know block carries the same name.
    expect(html).toContain(`Hosted model: ${expected}`);
  });

  it('states storage on both pricing cards', () => {
    expect(html).toContain('Message text only, no attachments');
    expect(html).toContain('Your own Postgres database');
    expect(html).toContain('https://neon.com/pricing');
  });

  it('links Questions from the menu sheet, after Pricing', () => {
    const pricing = html.indexOf('>Pricing<');
    const questions = html.indexOf('>Questions<');
    expect(pricing).toBeGreaterThan(-1);
    expect(questions).toBeGreaterThan(pricing);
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
