import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import { Sidebar } from './Sidebar';

/**
 * The sticky shell (Dec 10 build-owner request, outranking the prototypes,
 * whose sidebar scrolls as one block): at desktop widths the brand stays
 * pinned at the top of the sidebar and the account trigger — the user
 * menu's entry point — stays pinned at its foot, while the middle scrolls
 * in `.shell-side-scroll`. This guard pins the structure that makes that
 * possible: the brand first, the scroll region between, and the account
 * block after it, outside the scroll region so the region's overflow can
 * never clip the account menu's popover. The scroll behavior itself is
 * `.shell-side-scroll`'s (shell.css); a structural change here must rerun
 * the 1280px walk, not relax this test.
 */

function sidebarMarkup(): string {
  // The sidebar directly: inside AppShell it renders only when the counts
  // promise resolves, and tests pass no counts — AppShell shows its
  // fallback aside instead.
  return renderToStaticMarkup(<Sidebar activeView="inbox" onSignOut={async () => {}} />);
}

describe('the sidebar pins the brand and the account trigger (sticky shell)', () => {
  test('the brand, the scroll region and the account block render in order', () => {
    const markup = sidebarMarkup();
    const brand = markup.indexOf('pg-brand');
    const scroll = markup.indexOf('shell-side-scroll');
    const me = markup.indexOf('shell-me');
    expect(brand).toBeGreaterThanOrEqual(0);
    expect(scroll).toBeGreaterThan(brand);
    expect(me).toBeGreaterThan(scroll);
  });

  test('the account block sits outside the scroll region', () => {
    const markup = sidebarMarkup();
    const scroll = markup.indexOf('class="shell-side-scroll"');
    const me = markup.indexOf('class="shell-me"');
    expect(scroll).toBeGreaterThanOrEqual(0);
    expect(me).toBeGreaterThan(scroll);
    // Div-nesting check: between the scroll region's opening tag and the
    // account block, as many <div>s close as open. If the account block
    // ever moved inside the scroll region, the region's <div> would still
    // be open here and the counts would differ by one.
    const between = markup.slice(scroll, me);
    const opens = (between.match(/<div\b/g) ?? []).length;
    const closes = (between.match(/<\/div>/g) ?? []).length;
    expect(opens).toBe(closes);
  });
});
