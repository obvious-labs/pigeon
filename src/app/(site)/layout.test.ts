/**
 * AL-8 (Dec 10 audit): the home page's browser tab read "Pigeon · Pigeon" —
 * the (site) layout's plain title composes through the root template
 * (`%s · Pigeon`, PR #193), so the site name was applied twice. The layout
 * now pins an absolute title, the same shape as the #210 404 fix on
 * /inbox/{hole}: the pinned words bypass the template. Pins the metadata
 * object itself, since the title never appears in static markup.
 */
import { createElement } from 'react';
import { prerender } from 'react-dom/static';
import { afterEach, describe, expect, it, vi } from 'vitest';

import * as envModule from '@/env';

vi.mock('next/server', () => ({ connection: async () => {} }));
vi.mock('@/db', () => ({ getDb: vi.fn() }));

/** The env the layout reads, stubbed per test (never the real process.env). */
function stubEnv(siteWidgetKey: string | undefined): void {
  vi.spyOn(envModule, 'getEnv').mockReturnValue({
    appEnv: 'production',
    siteWidgetKey,
  } as ReturnType<typeof envModule.getEnv>);
}

afterEach(() => {
  vi.restoreAllMocks();
});

/** Renders the (site) layout around a stub child, as the pages embed it. */
async function renderSiteLayout(): Promise<string> {
  const { default: SiteLayout } = await import('./layout');
  const { prelude } = await prerender(createElement(SiteLayout, { children: 'page body' }));
  let html = '';
  const reader = prelude.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    html += new TextDecoder().decode(value);
  }
  return html;
}

describe('the (site) layout tab title (AL-8)', () => {
  it('is the absolute words "Pigeon", not a template composition', async () => {
    const { metadata } = await import('./layout');
    expect(metadata.title).toEqual({ absolute: 'Pigeon' });
  });
});

describe('the (site) layout widget script (DB-5, D-06)', () => {
  it('loads no widget script for a fork: SITE_WIDGET_KEY unset omits it entirely', async () => {
    stubEnv(undefined);
    const html = await renderSiteLayout();
    expect(html).not.toContain('trypigeon.app/widget.js');
    expect(html).not.toContain('<script');
  });

  it('loads the widget script only when the widget key is set (hosted, unchanged)', async () => {
    stubEnv('fork-host-key');
    const html = await renderSiteLayout();
    expect(html).toContain('https://trypigeon.app/widget.js');
    expect(html).toContain('data-key="fork-host-key"');
  });
});

describe('the legal pages stay on trypigeon.app (DB-5, D-06)', () => {
  it('the privacy page names trypigeon.app as the covered service and contact', async () => {
    const { default: PrivacyPage } = await import('./privacy/page');
    const { prelude } = await prerender(createElement(PrivacyPage, {}));
    let html = '';
    const reader = prelude.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      html += new TextDecoder().decode(value);
    }
    expect(html).toContain('This page covers trypigeon.app');
    expect(html).toContain('mailto:privacy@trypigeon.app');
  });

  it('the terms page names trypigeon.app as the covered service and contact', async () => {
    const { default: TermsPage } = await import('./terms/page');
    const { prelude } = await prerender(createElement(TermsPage, {}));
    let html = '';
    const reader = prelude.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      html += new TextDecoder().decode(value);
    }
    expect(html).toContain('These terms cover the hosted service at trypigeon.app');
    expect(html).toContain('mailto:hello@trypigeon.app');
  });
});
