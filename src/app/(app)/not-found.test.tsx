/**
 * The (app) 404 rendered server-side like the other UI tests: the shared
 * NotFound screen (S-4) — the site 404's words, inside the shell's
 * PageShell — is what can drift.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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

  // The shared NotFound reuses the site sheet's hero-scale heading; inside
  // the shell it must take the app's page-title scale instead (S-4 checker
  // drift: an 89.6px h1 at 1280). Scoped to .shell-page, so the signed-out
  // site 404 keeps the hero scale.
  it('takes the app page-title scale, not the site hero scale, inside the shell', () => {
    const css = readFileSync(join(process.cwd(), 'src/ui/shell/shell.css'), 'utf8');
    expect(css).toMatch(/\.shell-page \.cl-h1 \{[^}]*font-size:\s*clamp\(30px,\s*3\.4vw,\s*44px\)/);
    expect(css.match(/\.cl-h1/g)).toHaveLength(1); // the scoped override is the shell's only word on .cl-h1
  });
});
