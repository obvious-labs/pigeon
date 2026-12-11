// The menus package's regression guards (design sweep D-25, D-26, D-27):
// one account-menu list on both surfaces, the phone Menu sheet's focus and
// card alignment, and the Pages sheet's current marks, mono counts, New
// pigeonhole row and dock covering.
// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { actionOk } from '@/core/shared/action-result';
import { DEMO_PERSON } from './account';
import { AccountMenuBody, ACCOUNT_MENU_ITEMS, WORKSPACE_MENU_ITEMS } from './account-menu';
import { dockHiddenWhileSheetOpen, MenuSheet, PagesSheet } from './PhoneFrame';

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

/** The visible item labels of a rendered menu/sheet, in order. */
function itemLabels(markup: string): string[] {
  return [...markup.matchAll(/role="menuitem"[^>]*>([^<]*)/g)]
    .map((m) => m[1]?.trim())
    .filter((label): label is string => Boolean(label));
}

describe('D-25: one account-menu list on both surfaces', () => {
  it('the list has Feedback with its count and Rename filed under the workspace run', () => {
    expect(ACCOUNT_MENU_ITEMS.map((item) => item.label)).toEqual([
      'Feedback',
      'Team',
      'Billing',
      'Replay setup',
      'Rename workspace',
      'Sign-in and sessions',
      'Sign out',
    ]);
    expect(WORKSPACE_MENU_ITEMS.map((item) => item.label)).toEqual([
      'Feedback',
      'Team',
      'Billing',
      'Replay setup',
      'Rename workspace',
    ]);
  });

  it('the desktop account menu and the phone Menu sheet draw the same items in the same order', () => {
    const desktop = renderToStaticMarkup(
      <AccountMenuBody person={DEMO_PERSON} actions={{ onSignOut: async () => {} }} />,
    );
    const phone = renderToStaticMarkup(
      <MenuSheet person={DEMO_PERSON} onSignOut={async () => {}} />,
    );
    expect(itemLabels(desktop)).toEqual(itemLabels(phone));
    // Feedback reaches both surfaces, and only once per surface.
    for (const markup of [desktop, phone]) {
      expect(markup.match(/Feedback/g) ?? []).toHaveLength(1);
      expect(markup).toContain('Rename workspace');
    }
  });

  // #267: the menu marks the page you are on — aria-current plus the
  // raised row (menu.css pairs it with ground text, pinned by
  // menu-current-row-contrast.test.ts) — on both surfaces alike.
  it('marks the current page with aria-current on both surfaces (#267)', () => {
    const desktop = renderToStaticMarkup(
      <AccountMenuBody
        person={DEMO_PERSON}
        actions={{ onSignOut: async () => {} }}
        pathname="/team"
      />,
    );
    const phone = renderToStaticMarkup(
      <MenuSheet person={DEMO_PERSON} onSignOut={async () => {}} pathname="/team" />,
    );
    for (const markup of [desktop, phone]) {
      const current = [...markup.matchAll(/aria-current="page"[^>]*>([^<]*)/g)].map((m) =>
        m[1]?.trim(),
      );
      expect(current).toEqual(['Team']);
    }
    // No pathname, no mark (shell previews without a page).
    const bare = renderToStaticMarkup(
      <AccountMenuBody person={DEMO_PERSON} actions={{ onSignOut: async () => {} }} />,
    );
    expect(bare).not.toContain('aria-current');

    // /settings marks the Rename workspace button row on both surfaces —
    // aria-current rides MenuItem's button variant (#267 gap).
    for (const render of [
      () => (
        <AccountMenuBody
          person={DEMO_PERSON}
          actions={{ onSignOut: async () => {} }}
          pathname="/settings"
        />
      ),
      () => <MenuSheet person={DEMO_PERSON} onSignOut={async () => {}} pathname="/settings" />,
    ]) {
      const markup = renderToStaticMarkup(render());
      const current = [...markup.matchAll(/aria-current="page"[^>]*>([^<]*)/g)].map((m) =>
        m[1]?.trim(),
      );
      expect(current).toEqual(['Rename workspace']);
    }
  });

  it('marks each account page as current from its own pathname', () => {
    const cases: [string, string][] = [
      ['/feedback', 'Feedback'],
      ['/team', 'Team'],
      ['/billing', 'Billing'],
      ['/onboarding?replay=1', 'Replay setup'],
      // /settings is the Rename workspace page — marked via the button
      // variant of MenuItem (aria-current, raised row; #267 gap).
      ['/settings', 'Rename workspace'],
      // The security page marks its own row, not Rename's (issue #330).
      ['/settings/security', 'Sign-in and sessions'],
    ];
    for (const [pathname, label] of cases) {
      const markup = renderToStaticMarkup(
        <AccountMenuBody
          person={DEMO_PERSON}
          actions={{ onSignOut: async () => {} }}
          pathname={pathname}
        />,
      );
      const current = [...markup.matchAll(/aria-current="page"[^>]*>([^<]*)/g)].map((m) =>
        m[1]?.trim(),
      );
      expect(current, pathname).toEqual([label]);
    }
    // The inbox marks no account-menu row: none of these pages is current.
    const inbox = renderToStaticMarkup(
      <AccountMenuBody
        person={DEMO_PERSON}
        actions={{ onSignOut: async () => {} }}
        pathname="/inbox/all"
      />,
    );
    expect(inbox).not.toContain('aria-current');
  });

  it('marks the account run on the phone sheet too (the F2 drift)', () => {
    // The regression: the phone Menu sheet passed the pathname to the
    // workspace run but dropped it for the account run, so "Sign-in and
    // sessions" lost its current marker at 390px while "Rename workspace"
    // kept its own.
    for (const [pathname, label] of [
      ['/settings/security', 'Sign-in and sessions'],
      ['/team', 'Team'],
    ] as const) {
      const markup = renderToStaticMarkup(
        <MenuSheet person={DEMO_PERSON} onSignOut={async () => {}} pathname={pathname} />,
      );
      const current = [...markup.matchAll(/aria-current="page"[^>]*>([^<]*)/g)].map((m) =>
        m[1]?.trim(),
      );
      expect(current, `${pathname} on the phone sheet`).toEqual([label]);
    }
  });
});

describe('D-26: the phone Menu sheet focuses in, and its card lines up', () => {
  let root: Root | undefined;
  let host: HTMLDivElement | undefined;

  afterEach(() => {
    act(() => root?.unmount());
    host?.remove();
  });

  it('moves focus to the first item when the sheet opens (the MenuPopover stands down for a composite body)', async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    // The sheet renders inside a popover with the trigger before it; the
    // trigger starts focused, as the real dock button would.
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    act(() => {
      root!.render(<MenuSheet person={DEMO_PERSON} onSignOut={async () => {}} />);
    });
    // The sheet's focus move is deferred one frame past the popover's
    // opener record (see PhoneFrame); let the frame land.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    const firstItem = host.querySelector<HTMLElement>('[role="menuitem"]');
    expect(firstItem?.textContent).toContain('Feedback');
    expect(document.activeElement).toBe(firstItem);
  });

  it('the shell stylesheet aligns the account card with the items', () => {
    const css = readFileSync(join(process.cwd(), 'src/ui/shell/shell.css'), 'utf8');
    expect(css).toMatch(/html \.pg-phone-sheet \.pg-me \{[^}]*margin-inline: var\(--space-3\)/);
  });
});

describe('D-27: the Pages sheet carries the sidebar marks', () => {
  const markup = () =>
    renderToStaticMarkup(
      <PagesSheet
        activeView="inbox"
        activePigeonholeSlug="bug"
        counts={liveCounts}
        onResumeAmi={async () => actionOk(null)}
        onClose={() => {}}
      />,
    );

  it('marks the current view and pigeonhole with aria-current', () => {
    const html = markup();
    const currents = [...html.matchAll(/<a role="menuitem"[^>]*aria-current="page"[^>]*>/g)].map(
      (m) => m[0],
    );
    expect(currents).toHaveLength(2);
    expect(html).toContain('href="/inbox/all"');
    expect(html).toMatch(/href="\/inbox\/all"[^>]*aria-current="page"/);
    expect(html).toMatch(/href="\/inbox\/bug"[^>]*aria-current="page"/);
  });

  it('draws the counts in the mono count class and closes the list with New pigeonhole', () => {
    const html = markup();
    expect(html).not.toContain('class="phone-menu-count"');
    expect(html.match(/pg-phone-menu-count/g)?.length).toBeGreaterThanOrEqual(5);
    expect(html).toContain('New pigeonhole');
    expect(html).toContain('href="/pigeonhole-settings?new=1"');
  });

  it('hides the dock while the Pages or Find sheet is open, never for the Menu sheet', () => {
    expect(dockHiddenWhileSheetOpen('pages')).toBe(true);
    expect(dockHiddenWhileSheetOpen('find')).toBe(true);
    expect(dockHiddenWhileSheetOpen(null)).toBe(false);
  });
});
