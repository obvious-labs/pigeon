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

import { MenuPopover, menuPlacement, type MenuPopoverTriggerProps } from '@design/components/Menu';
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

describe('menuPlacement (pure flip-and-clamp decision, MV-1)', () => {
  it('opens below when the room below fits the list', () => {
    expect(menuPlacement(400, 100, 200)).toEqual({ side: 'bottom', offset: 0 });
  });

  it('opens above when the list would cross the lower edge', () => {
    expect(menuPlacement(120, 400, 200)).toEqual({ side: 'top', offset: 0 });
  });

  it('opens below exactly at the boundary', () => {
    expect(menuPlacement(200, 0, 200)).toEqual({ side: 'bottom', offset: 0 });
  });

  // MV-1 (owner repro, Dec 10): Move button 228px from the top of a 669px
  // window, ~440px free below, list ~560px. The old flip opened upward
  // with its top at -121px; now the roomier side clamps instead.
  it('clamps below when neither side fits and below is roomier (the Move menu repro)', () => {
    expect(menuPlacement(440, 228, 560)).toEqual({ side: 'bottom', offset: 120 });
  });

  it('clamps above when neither side fits and above is roomier', () => {
    expect(menuPlacement(228, 440, 560)).toEqual({ side: 'top', offset: 120 });
  });

  it('picks below when both sides are equally short', () => {
    expect(menuPlacement(100, 100, 560)).toEqual({ side: 'bottom', offset: 460 });
  });

  it('never lets the offset exceed the list height (a tiny list in a tiny viewport)', () => {
    const placement = menuPlacement(0, 0, 560);
    expect(placement.offset).toBeLessThanOrEqual(560);
    expect(placement.offset).toBeGreaterThanOrEqual(0);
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

  it('flips above when the room above fits and below does not', () => {
    // happy-dom has no layout: every rect and offsetHeight reads 0, so the
    // measurement reduces to innerHeight vs the mocked list height. The
    // wrapper sits at the viewport's foot (bottom 100 of 100): 100px below
    // past the gap, none above.
    const inner = vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(100);
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      top: 100,
      bottom: 100,
      height: 0,
      left: 0,
      right: 0,
      width: 0,
      x: 0,
      y: 0,
      toJSON: () => {},
    } as DOMRect);
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(200);
    renderPopover(
      <MenuPopover defaultOpen trigger={Trigger}>
        <Items />
      </MenuPopover>,
    );
    expect(inner).toHaveBeenCalled();
    expect(height).toHaveBeenCalled();
    expect(rect).toHaveBeenCalled();
    // roomBelow = 100 - 100 - 8 < 200, roomAbove = 100 - 4 = 96 < 200:
    // neither side fits, above is roomier, so the list opens upward and
    // clamps its top edge to the viewport's upper edge (offset 200 - 96).
    const list = host.querySelector<HTMLElement>('.pg-menu')!;
    expect(list.className).toContain('pg-menu--above');
    expect(list.style.bottom).toBe('calc(100% + var(--space-1) - 104px)');
  });

  it('clamps below instead of flipping above when nothing fits above', () => {
    // The old flip put the whole list off-screen here (top at -200px of a
    // 100px window). With no room above, below is the roomier side.
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(100);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(200);
    renderPopover(
      <MenuPopover defaultOpen trigger={Trigger}>
        <Items />
      </MenuPopover>,
    );
    const list = host.querySelector<HTMLElement>('.pg-menu')!;
    expect(list.className).not.toContain('pg-menu--above');
    // roomBelow = 100 - 0 - 8 = 92, so the offset is 200 - 92 = 108: the
    // list's bottom edge lands exactly on the viewport's lower edge.
    expect(list.style.top).toBe('calc(100% + var(--space-2) - 108px)');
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

  // MV-1 (owner repro, Dec 10): the Move menu opened above its trigger with
  // its top at -121px, putting Bug and How-to off-screen. When neither side
  // fits, the roomier side holds the list and the clamp pulls it back
  // inside the viewport: the list's edge must land exactly on the
  // viewport's edge, never past it.
  it('clamps to the viewport when neither side fits (the Move menu repro)', () => {
    // The owner's repro: a 669px window, the Move button's top 228px down
    // (bottom just under it), ~440px free below, list ~560px. Neither side
    // fits; below is roomier, so it opens downward, clamped.
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(669);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      top: 228,
      bottom: 229,
      height: 1,
      left: 0,
      right: 0,
      width: 0,
      x: 0,
      y: 0,
      toJSON: () => {},
    } as DOMRect);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(560);
    renderPopover(
      <MenuPopover defaultOpen trigger={Trigger}>
        <Items />
      </MenuPopover>,
    );
    const list = host.querySelector<HTMLElement>('.pg-menu')!;
    // Downward (the roomier side), pulled up by the overflow past the room.
    expect(list.className).not.toContain('pg-menu--above');
    // roomBelow = 669 - 229 - 8 = 432, so the offset is 560 - 432 = 128:
    // top = 100% + 8px - 128px puts the list's bottom exactly at 669px,
    // the viewport's lower edge.
    expect(list.style.top).toBe('calc(100% + var(--space-2) - 128px)');
  });

  it('clamps above when the room above is the roomier side', () => {
    // Trigger near the foot of a 669px window: 60px below, 600px above.
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(669);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      top: 609,
      bottom: 669,
      height: 0,
      left: 0,
      right: 0,
      width: 0,
      x: 0,
      y: 0,
      toJSON: () => {},
    } as DOMRect);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(560);
    renderPopover(
      <MenuPopover defaultOpen trigger={Trigger}>
        <Items />
      </MenuPopover>,
    );
    const list = host.querySelector<HTMLElement>('.pg-menu')!;
    expect(list.className).toContain('pg-menu--above');
    // roomAbove = 609 - 4 = 605 >= 560: it fits above, no clamp.
    expect(list.style.bottom).toBe('');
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
