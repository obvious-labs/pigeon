import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import { actionOk } from '@/core/shared/action-result';
import { DEMO_PERSON } from './account';
import { MenuSheet, PagesSheet } from './PhoneFrame';

/**
 * WCAG 1.3.1 via the ARIA menu pattern (axe `aria-required-parent`,
 * critical): every `role="menuitem"` must sit inside a `role="menu"`
 * container. The phone sheets used to render `MenuItem`s bare inside their
 * navs — with the Pages drawer open at 390px, axe reported the violation
 * on all 13 drawer items; the drawer closed stayed clean, which is why
 * only an open-drawer walk catches it.
 *
 * The fix wraps each sheet's item run in a `role="menu"` container. This
 * guard pins that shape: if a future edit renders a `MenuItem` (or any
 * `role="menuitem"`) without a `menu` ancestor, rerun the axe rule
 * rather than loosening the structure here.
 */

const liveCounts = {
  inboxOpen: 61,
  holes: [{ id: 'h1', name: 'Bug', slug: 'bug', open: 12, amiMayDraft: true }],
  flocksInAir: 3,
  amiDrafts: 6,
  connectorsConnected: 6,
  connectorsTotal: 6,
  amiAnsweredToday: 38,
  amiPaused: false,
};

const VOID_TAGS = new Set(['br', 'hr', 'img', 'input', 'meta', 'link']);

/**
 * The elements carrying `role="menuitem"` whose ancestry (in the rendered
 * markup) holds no `role="menu"`, reported as `tag#class` for the failure
 * message. A tiny tag stack over the server-rendered HTML: React's
 * serializer closes every non-void element explicitly.
 */
function menuitemsWithoutMenuAncestor(markup: string): string[] {
  const stack: { name: string; role?: string }[] = [];
  const orphans: string[] = [];
  for (const match of markup.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:[^>"']|"[^"]*")*)>/g)) {
    const [, closing, name, rest] = match;
    if (closing || name === undefined || rest === undefined) continue;
    const lower = name.toLowerCase();
    const attrs = rest.replace(/\/$/, '');
    const selfClosing = rest.trimEnd().endsWith('/');
    const role = /role="([^"]*)"/.exec(attrs)?.[1];
    if (!selfClosing && !VOID_TAGS.has(lower)) {
      stack.push({ name: lower, role });
    }
    if (role === 'menuitem' && !stack.some((el) => el.role === 'menu')) {
      orphans.push(`${lower}.${/class="([^"]*)"/.exec(attrs)?.[1] ?? ''}`);
    }
  }
  return orphans;
}

describe('drawer menuitems sit inside a menu container (WCAG 1.3.1)', () => {
  const pagesLive = {
    name: 'Pages sheet',
    markup: () =>
      renderToStaticMarkup(
        <PagesSheet
          activeView="inbox"
          activePigeonholeSlug="bug"
          counts={liveCounts}
          onResumeAmi={async () => actionOk(null)}
          onClose={() => {}}
        />,
      ),
  };
  const pagesDemo = {
    name: 'Pages sheet (demo counts)',
    markup: () =>
      renderToStaticMarkup(
        <PagesSheet
          activeView="none"
          onResumeAmi={async () => actionOk(null)}
          onClose={() => {}}
        />,
      ),
  };
  const menuWithRename = {
    name: 'Menu sheet',
    markup: () =>
      renderToStaticMarkup(
        <MenuSheet person={DEMO_PERSON} onSignOut={async () => {}} onRename={() => {}} />,
      ),
  };
  const menuWithoutRename = {
    name: 'Menu sheet (no rename action)',
    markup: () =>
      renderToStaticMarkup(<MenuSheet person={DEMO_PERSON} onSignOut={async () => {}} />),
  };
  const sheets = [pagesLive, pagesDemo, menuWithRename, menuWithoutRename];

  test('every role=menuitem has a role=menu ancestor, in every sheet state', () => {
    for (const sheet of sheets) {
      const markup = sheet.markup();
      const orphans = menuitemsWithoutMenuAncestor(markup);
      expect(
        orphans,
        `${sheet.name} renders menuitems without a menu parent: ${orphans.join(', ')}`,
      ).toEqual([]);
    }
  });

  test('the Pages sheet wraps each item run in its own menu container', () => {
    const markup = pagesLive.markup();
    // One container per nav (views, pigeonholes), each starting on a link.
    expect(markup.match(/<div role="menu">/g)).toHaveLength(2);
    // The example item, before and after: the link kept role="menuitem"
    // and gained the menu parent the pattern requires.
    expect(markup).toContain('<div role="menu"><a role="menuitem" href="/inbox/all"');
    expect(markup).toContain('<nav aria-label="Views"><span');
  });

  test('the Menu sheet wraps its workspace and account runs separately', () => {
    const markup = menuWithRename.markup();
    expect(markup.match(/<div role="menu">/g)).toHaveLength(2);
    expect(markup).toContain('<span class="pg-phone-menu-count">0</span>');
    expect(markup).toContain('Rename workspace');
  });
});
