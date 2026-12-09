import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import { AppShell } from './AppShell';

/**
 * The axe `region` rule (best practice): all visible content must sit in a
 * landmark. The T6 re-walk found one moderate `region` violation at 390px
 * on the W-46 states, on the brand wordmark of the phone bar: the bar
 * renders the brand and the Pages button outside any landmark (verified
 * with axe 4.14 on a venue — the only node it named was
 * `.shell-brand-slot > .pg-brand > .pg-wordmark`; the dock's buttons it
 * leaves, so the bar is the fix, not the dock).
 *
 * The phone bar is the page's header at phone width, so it carries
 * `role="banner"`. At 1280px the bar is display:none and the scan was
 * clean, which is why only a phone-width walk caught it. This guard pins
 * that shape: a phone bar without the banner role must rerun the axe
 * rule, not relax this test.
 */

function shellMarkup(): string {
  return renderToStaticMarkup(
    <AppShell pathname="/inbox/all" onSignOut={async () => {}}>
      <p>page</p>
    </AppShell>,
  );
}

describe('the phone bar is a banner landmark (axe region, 390px)', () => {
  test('the phone bar carries the banner role', () => {
    expect(shellMarkup()).toContain('<div class="phone-bar" role="banner">');
  });

  test('the brand and the Pages button render inside the banner', () => {
    const markup = shellMarkup();
    const bannerOpen = markup.indexOf('<div class="phone-bar" role="banner">');
    expect(bannerOpen).toBeGreaterThanOrEqual(0);
    // React renders in order: the banner opens before its brand slot, and
    // the Pages button follows inside the same bar.
    const brand = markup.indexOf('shell-brand-slot');
    const pages = markup.indexOf('phone-pages');
    expect(brand).toBeGreaterThan(bannerOpen);
    expect(pages).toBeGreaterThan(brand);
  });
});
