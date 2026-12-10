// woc_dsMenu1 behavior tests: the MenuPopover owns open/close, Escape,
// outside-click close, keyboard navigation, focus return (rev 11) and edge
// flipping, and call sites wire none of it themselves. These run in
// happy-dom (per-file environment) because the behaviors are DOM events;
// the rest of the suite stays server-rendered.
// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';

import { MenuPopover, menuFlipSide, type MenuPopoverTriggerProps } from '@design/components/Menu';
import { Button } from '@design/components/Button';

function Trigger(props: MenuPopoverTriggerProps) {
  return (
    <Button tone="secondary" {...props}>
      Snooze
    </Button>
  );
}

function Items() {
  return (
    <>
      <MenuItem_ label="Later today" />
      <MenuItem_ label="Tomorrow morning" />
      <MenuItem_ label="Next Monday" />
    </>
  );
}

function MenuItem_({ label }: { label: string }) {
  return (
    <button type="button" role="menuitem" className="pg-menu-item">
      {label}
    </button>
  );
}

function pressKey(key: string) {
  act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

function pointerDownAt(target: Element) {
  act(() => {
    target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  });
}

describe('menuFlipSide (pure flip decision)', () => {
  it('opens below when the room below fits the list', () => {
    expect(menuFlipSide(400, 200)).toBe('bottom');
  });

  it('opens above when the list would cross the lower edge', () => {
    expect(menuFlipSide(120, 200)).toBe('top');
  });

  it('opens below exactly at the boundary', () => {
    expect(menuFlipSide(200, 200)).toBe('bottom');
  });
});

describe('MenuPopover behavior', () => {
  let host: HTMLDivElement;
  let root: Root;

  const renderPopover = (ui: React.ReactNode) => {
    host = document.body.appendChild(document.createElement('div'));
    root = createRoot(host);
    act(() => root.render(ui));
  };

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.restoreAllMocks();
  });

  function menuItems(): HTMLElement[] {
    return Array.from(host.querySelectorAll<HTMLElement>('[role="menuitem"]'));
  }

  function item(n: number): HTMLElement {
    const items = menuItems();
    const found = items[n];
    expect(found, `menu item ${n} rendered (got ${items.length})`).toBeTruthy();
    return found!;
  }

  function triggerButton(): HTMLButtonElement {
    return host.querySelector('button')!;
  }

  it('opens on trigger click and closes on the second click', () => {
    renderPopover(
      <MenuPopover trigger={Trigger}>
        <Items />
      </MenuPopover>,
    );
    expect(triggerButton().getAttribute('aria-expanded')).toBe('false');
    act(() => triggerButton().click());
    expect(triggerButton().getAttribute('aria-expanded')).toBe('true');
    expect(menuItems()).toHaveLength(3);
    act(() => triggerButton().click());
    expect(triggerButton().getAttribute('aria-expanded')).toBe('false');
    expect(menuItems()).toHaveLength(0);
  });

  it('closes on Escape', () => {
    renderPopover(
      <MenuPopover defaultOpen trigger={Trigger}>
        <Items />
      </MenuPopover>,
    );
    expect(menuItems()).toHaveLength(3);
    pressKey('Escape');
    expect(menuItems()).toHaveLength(0);
  });

  // Shared helper: a keydown on an element (the list's handlers are
  // React-delegated, so document-level dispatches do not reach them).
  function keyOn(el: HTMLElement, key: string) {
    act(() => {
      el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    });
  }

  it('closes on a pointer down outside the trigger and list', () => {
    renderPopover(
      <MenuPopover defaultOpen trigger={Trigger}>
        <Items />
      </MenuPopover>,
    );
    pointerDownAt(document.body);
    expect(menuItems()).toHaveLength(0);
  });

  it('stays open on a pointer down inside the list', () => {
    renderPopover(
      <MenuPopover defaultOpen trigger={Trigger}>
        <Items />
      </MenuPopover>,
    );
    pointerDownAt(item(0));
    expect(menuItems()).toHaveLength(3);
  });

  it('moves focus with the arrow keys, Home and End', () => {
    renderPopover(
      <MenuPopover defaultOpen trigger={Trigger}>
        <Items />
      </MenuPopover>,
    );
    expect(document.activeElement).toBe(item(0)); // focus moves in on open

    keyOn(item(0), 'ArrowDown');
    expect(document.activeElement).toBe(item(1));
    keyOn(item(1), 'ArrowUp');
    expect(document.activeElement).toBe(item(0));
    keyOn(item(0), 'End');
    expect(document.activeElement).toBe(item(2));
    keyOn(item(2), 'Home');
    expect(document.activeElement).toBe(item(0));
  });

  it('closes on Tab from an item (a menu is not a tab stop)', () => {
    renderPopover(
      <MenuPopover defaultOpen trigger={Trigger}>
        <Items />
      </MenuPopover>,
    );
    keyOn(item(0), 'Tab');
    expect(menuItems()).toHaveLength(0);
  });

  it('returns focus to the trigger on Escape (rev 11)', () => {
    renderPopover(
      <MenuPopover trigger={Trigger}>
        <Items />
      </MenuPopover>,
    );
    // The real path: the trigger has focus when the menu opens.
    act(() => triggerButton().focus());
    act(() => triggerButton().click());
    pressKey('Escape');
    expect(document.activeElement).toBe(triggerButton());
  });

  it('returns focus to the trigger on outside click (rev 11)', () => {
    renderPopover(
      <MenuPopover trigger={Trigger}>
        <Items />
      </MenuPopover>,
    );
    act(() => triggerButton().focus());
    act(() => triggerButton().click());
    pointerDownAt(document.body);
    expect(document.activeElement).toBe(triggerButton());
  });

  it('returns focus to the trigger on item activation (rev 11)', () => {
    renderPopover(
      <MenuPopover trigger={Trigger}>
        <Items />
      </MenuPopover>,
    );
    act(() => triggerButton().focus());
    act(() => triggerButton().click());
    act(() => item(1).click());
    expect(menuItems()).toHaveLength(0);
    expect(document.activeElement).toBe(triggerButton());
  });

  it('reports every close path through onOpenChange (controlled)', () => {
    const onOpenChange = vi.fn();
    renderPopover(
      <MenuPopover open defaultOpen={false} onOpenChange={onOpenChange} trigger={Trigger}>
        <Items />
      </MenuPopover>,
    );
    expect(menuItems()).toHaveLength(3);
    pressKey('Escape');
    expect(onOpenChange).toHaveBeenCalledWith(false);
    // Controlled: the popover never flips its own visibility.
    expect(menuItems()).toHaveLength(3);
  });

  it('flips above when the list would cross the lower edge', () => {
    // happy-dom has no layout: every rect and offsetHeight reads 0, so the
    // measurement reduces to innerHeight vs the mocked list height.
    const inner = vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(100);
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(200);
    renderPopover(
      <MenuPopover defaultOpen trigger={Trigger}>
        <Items />
      </MenuPopover>,
    );
    expect(inner).toHaveBeenCalled();
    expect(height).toHaveBeenCalled();
    // roomBelow = 100 - 0, list 200: the list would cross the lower edge.
    expect(host.querySelector('.pg-menu')!.className).toContain('pg-menu--above');
  });

  it('opens below when the room below fits the list', () => {
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(200);
    renderPopover(
      <MenuPopover defaultOpen trigger={Trigger}>
        <Items />
      </MenuPopover>,
    );
    expect(host.querySelector('.pg-menu')!.className).not.toContain('pg-menu--above');
  });

  it('renders the phone sheet variant with a dialog trigger and closes on Escape', () => {
    const matchMedia = vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    } as unknown as MediaQueryList);
    renderPopover(
      <MenuPopover
        sheet
        sheetTitle="Snooze until"
        label="Snooze until"
        defaultOpen
        trigger={Trigger}
      >
        <Items />
      </MenuPopover>,
    );
    expect(matchMedia).toHaveBeenCalled();
    expect(triggerButton().getAttribute('aria-haspopup')).toBe('dialog');
    const sheet = host.querySelector('.pg-phone-sheet') ?? host.querySelector('[role="dialog"]');
    expect(sheet).toBeTruthy();
    pressKey('Escape');
    expect(triggerButton().getAttribute('aria-expanded')).toBe('false');
    // Still a dialog: the phone presentation is a sheet whether open or not.
    expect(triggerButton().getAttribute('aria-haspopup')).toBe('dialog');
  });

  it('hands the trigger props through the render prop (call sites wire nothing)', () => {
    const ref = createRef<HTMLButtonElement>();
    let seen: MenuPopoverTriggerProps | null = null;
    renderPopover(
      <MenuPopover trigger={(props) => ((seen = props), (<button ref={ref} {...props} />))}>
        <Items />
      </MenuPopover>,
    );
    expect(seen).not.toBeNull();
    expect(typeof seen!.onClick).toBe('function');
    expect(seen!['aria-expanded']).toBe(false);
    expect(seen!['aria-haspopup']).toBe('menu');
  });
});
