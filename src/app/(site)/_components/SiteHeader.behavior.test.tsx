// The phone header menu's close paths, as DOM behaviors (woc docs walk,
// D1 drift, Dec 10): at 390 px the open nav is itself the fixed
// full-viewport backdrop, so a tap on the blank sheet background targets
// the nav element rather than something outside it. That tap must close
// the menu, return focus to the Menu button, and die on the backdrop —
// the page underneath (only uncovered after the close) must not receive
// the click. Escape close and focus return are pinned so they do not
// regress while the backdrop path changes. These run in happy-dom
// (per-file environment) because the behaviors are DOM events; the rest
// of the suite stays server-rendered.
// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';

import { SiteHeader } from './SiteHeader';

describe('SiteHeader phone menu close paths (D1)', () => {
  let host: HTMLDivElement;
  let root: Root;

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  const renderHeader = () => {
    host = document.body.appendChild(document.createElement('div'));
    root = createRoot(host);
    act(() => root.render(<SiteHeader variant="doc" />));
  };

  const menuButton = (): HTMLButtonElement => {
    const button = host.querySelector<HTMLButtonElement>('.site-header-menu');
    expect(button, 'the Menu button rendered').toBeTruthy();
    return button!;
  };

  const openMenu = () => {
    act(() => menuButton().click());
  };

  const isOpen = () => host.querySelector('.site-header-sheet')?.hasAttribute('hidden') === false;

  function pointerDownAt(target: EventTarget) {
    act(() => {
      target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    });
  }

  function clickAt(target: EventTarget) {
    act(() => {
      target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
  }

  it('closes when a tap lands on the nav backdrop, not just outside the nav', () => {
    renderHeader();
    openMenu();
    expect(isOpen()).toBe(true);

    const nav = host.querySelector('nav')!;
    // A pointerdown on the backdrop alone does not close it (the click is
    // the close event, so the tap can be swallowed whole).
    pointerDownAt(nav);
    expect(isOpen()).toBe(true);

    clickAt(nav);
    expect(isOpen()).toBe(false);
  });

  it('returns focus to the Menu button after the backdrop close', () => {
    renderHeader();
    openMenu();
    clickAt(host.querySelector('nav')!);
    expect(document.activeElement).toBe(menuButton());
  });

  it('the backdrop tap dies there: nothing underneath receives the click', () => {
    renderHeader();
    openMenu();
    const received: Event[] = [];
    const spy = (event: Event) => received.push(event);
    document.addEventListener('click', spy);
    try {
      clickAt(host.querySelector('nav')!);
      expect(received).toHaveLength(0);
    } finally {
      document.removeEventListener('click', spy);
    }
  });

  it('Escape still closes the menu and returns focus to the Menu button', () => {
    renderHeader();
    openMenu();
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(menuButton());
  });

  it('a tap on the Brand inside the nav is not a backdrop tap', () => {
    renderHeader();
    openMenu();
    // The Brand is a link, not the backdrop: the close handler must leave
    // it to the link's own behavior rather than swallowing its click.
    const brand = host.querySelector('.site-header nav > a')!;
    clickAt(brand);
    expect(isOpen()).toBe(true);
  });
});
