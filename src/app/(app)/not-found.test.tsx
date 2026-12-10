/**
 * The (app) 404 rendered server-side like the other UI tests: the shared
 * NotFound screen (S-4) — the site 404's words, inside the shell's
 * PageShell — is what can drift.
 */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

import AppNotFound from './not-found';

describe('(app) not-found boundary', () => {
  it('says the page flew off with the ways back, word for word', () => {
    const html = renderToStaticMarkup(<AppNotFound />);
    expect(html).toContain('This page flew off.');
    expect(html).toContain('The link may be old, or the page moved.');
    expect(html).toContain('Go to the home page');
    expect(html).toContain('See the changelog');
    expect(html).toContain('href="/"');
    expect(html).toContain('href="/changelog"');
  });

  it('renders the 404 as a whole page (h1), not an inline note', () => {
    const html = renderToStaticMarkup(<AppNotFound />);
    expect(html).toContain('<h1');
  });

  it('renders inside the shell page container', () => {
    const html = renderToStaticMarkup(<AppNotFound />);
    expect(html).toContain('shell-page');
  });
});
