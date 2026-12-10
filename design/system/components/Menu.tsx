'use client';

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type CSSProperties,
  type ReactNode,
  type Ref,
} from 'react';
import { Sheet } from './Sheet';
import './dialog.css';
import './menu.css';

export interface MenuProps {
  /** Optional uppercase mono label above the items, as in the snooze menu. */
  title?: string;
  /** Accessible name for the menu. */
  label?: string;
  /** 'region' for a labeled panel of links (Find's matches); menus default. */
  role?: 'menu' | 'region' | 'none';
  /** The popover positions and measures the list; stories and it pass this. */
  menuRef?: Ref<HTMLDivElement>;
  /** id for the title element, so the list can point at it (aria-labelledby). */
  titleId?: string;
  /** id of the element that names the list, when `label` is not used. */
  labelledBy?: string;
  /** Extra classes beside pg-menu (the popover's side and position classes). */
  className?: string;
  /** Inline positioning from the popover's clamp (MV-1); stories pass none. */
  style?: CSSProperties;
  /** Keyboard handling; the popover owns the arrow-key navigation. */
  onKeyDown?: (event: ReactKeyboardEvent<HTMLDivElement>) => void;
  /** Activation handling; the popover closes on item activation. */
  onClick?: (event: ReactMouseEvent<HTMLDivElement>) => void;
  children: ReactNode;
}

export function Menu({
  title,
  label,
  role = 'menu',
  menuRef,
  titleId,
  labelledBy,
  className,
  style,
  onKeyDown,
  onClick,
  children,
}: MenuProps) {
  return (
    <div
      ref={menuRef}
      role={role}
      aria-label={label}
      aria-labelledby={!label && labelledBy ? labelledBy : undefined}
      className={className ? `pg-menu ${className}` : 'pg-menu'}
      style={style}
      onKeyDown={onKeyDown}
      onClick={onClick}
    >
      {title ? (
        <div id={titleId} className="pg-menu-title">
          {title}
        </div>
      ) : null}
      {children}
    </div>
  );
}

export interface MenuItemProps {
  current?: boolean;
  href?: string;
  onClick?: () => void;
  children: ReactNode;
}

export function MenuItem({ current, href, onClick, children }: MenuItemProps) {
  if (href) {
    return (
      <a
        role="menuitem"
        href={href}
        aria-current={current ? 'page' : undefined}
        className="pg-menu-item"
      >
        {children}
      </a>
    );
  }
  return (
    <button
      type="button"
      role="menuitem"
      aria-current={current ? 'page' : undefined}
      className="pg-menu-item"
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** The account menu's label block: the person's name over their workspace. */
export function MenuLabel({ children }: { children: ReactNode }) {
  return <div className="pg-menu-label">{children}</div>;
}

/** The second line of a menu label, e.g. the workspace name. */
export function MenuSublabel({ children }: { children: ReactNode }) {
  return <small className="pg-menu-sublabel">{children}</small>;
}

/** Which edge the popover opens from, measured against the viewport. */
export type MenuPopoverSide = 'top' | 'bottom';

/** Where the list sits once the placement has decided side and clamp. */
export interface MenuPlacement {
  side: MenuPopoverSide;
  /**
   * Pixels to pull the list's viewport edge inward when even the chosen
   * side cannot hold it (MV-1): the list is clamped to the viewport
   * instead of running off-screen. 0 when the chosen side fits as-is.
   */
  offset: number;
}

/**
 * The flip-and-clamp decision, pure so it is unit-testable (jsdom has no
 * layout): open on whichever side has room, and when neither side fits the
 * whole list, open on the roomier side and clamp the list to the viewport
 * (MV-1 — the Move menu once opened upward with its top at -121px). The
 * caller passes the room already reduced by the anchor gap on each side,
 * so applying `offset` as a negative `top` (side 'bottom') or `bottom`
 * (side 'top') lands the list's edge exactly on the viewport edge.
 */
export function menuPlacement(
  roomBelow: number,
  roomAbove: number,
  listHeight: number,
): MenuPlacement {
  // Fits below as drawn: the common case, no adjustment.
  if (listHeight <= roomBelow) return { side: 'bottom', offset: 0 };
  // Does not fit below but fits above: flip.
  if (listHeight <= roomAbove) return { side: 'top', offset: 0 };
  // Fits on neither side: the roomier side holds the clamped list.
  return roomBelow >= roomAbove
    ? { side: 'bottom', offset: listHeight - roomBelow }
    : { side: 'top', offset: listHeight - roomAbove };
}

/** Props the popover hands the call site's trigger element. */
export interface MenuPopoverTriggerProps {
  onClick: () => void;
  'aria-expanded': boolean;
  /** 'menu' for the popover; 'dialog' for the phone sheet, as the prototypes draw. */
  'aria-haspopup'?: 'menu' | 'dialog';
}

export interface MenuPopoverProps {
  /**
   * The trigger element, as a render prop so the call site keeps its own
   * markup (a tool button, the AccountTrigger): spread the handed-down
   * props onto it and wire nothing else.
   */
  trigger: (props: MenuPopoverTriggerProps) => ReactNode;
  /** Optional uppercase mono title above the items, as in the snooze menu. */
  title?: string;
  /** Accessible name for the list. */
  label?: string;
  /**
   * Controlled open state (Find's results panel). When `open` is passed
   * the popover never flips its own visibility: the caller owns `open`,
   * and the popover reports every close path (Escape, outside click,
   * item activation) through `onOpenChange`.
   */
  open?: boolean;
  /** Open on first render; for stories and tests. */
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** On the phone (under 800px) opens as a bottom sheet instead. */
  sheet?: boolean;
  /** The sheet's head title, e.g. "Snooze until" (phone variant). */
  sheetTitle?: string;
  /** Draws the grab handle on the sheet head (the account Menu sheet;
   * the prototypes leave it off the snooze and Pages sheets). */
  sheetGrab?: boolean;
  /** 'region' for a labeled panel of links (Find's matches); 'none' when the
   * content owns its own menu runs (the phone account Menu sheet). */
  contentRole?: 'menu' | 'region' | 'none';
  /** false leaves positioning to the content's own CSS (Find's fixed panel). */
  anchored?: boolean;
  /** Stretch the wrapper and list to full width (the account menu). */
  stretch?: boolean;
  /** Extra classes on the list (Find's pg-side-find-panel). */
  contentClassName?: string;
  children: ReactNode;
}

/**
 * The anchor gaps the popover's CSS offsets the list by on each side
 * (menu.css: `calc(100% + var(--space-2))` below, `var(--space-1)` above).
 * The measurement subtracts them so the clamp lands on the viewport edge.
 */
const MENU_GAP_BELOW = 8; // var(--space-2)
const MENU_GAP_ABOVE = 4; // var(--space-1)

/** The phone breakpoint, shared with the shell's CSS (shell.css). */
function useIsPhone() {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 799px)');
    const update = () => setPhone(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return phone;
}

/**
 * The Menu popover (woc_dsMenu1): a trigger plus the list, owning open and
 * close, Escape, outside-click close, arrow-key navigation, focus return
 * to the trigger on every close path, and edge flipping — a menu whose
 * items would cross the viewport's lower edge opens upward, as the account
 * menu does at the foot of the sidebar. Call sites pass the trigger and
 * the items and wire none of the behavior themselves.
 *
 * In-house by design: the design system imports react and its own modules
 * only (the eslint boundary), and the prototypes' menu markup is exactly
 * the pg-menu classes this module ships — the popover composes them with
 * the same hand-rolled focus discipline the Dialog uses.
 *
 * On the phone (under 800px) a `sheet` menu opens as a titled sheet over a
 * scrim, as the prototypes' phone menu states draw it (answer.html
 * #inbox-snooze-phone, #bottom-menu-phone); the trigger's aria-haspopup
 * becomes "dialog" to match.
 */
export function MenuPopover({
  trigger,
  title,
  label,
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  sheet = false,
  sheetTitle,
  sheetGrab = false,
  contentRole = 'menu',
  anchored = true,
  stretch = false,
  contentClassName,
  children,
}: MenuPopoverProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const open = controlledOpen ?? uncontrolledOpen;
  const phone = useIsPhone();
  const asSheet = sheet && phone;

  const wrapperRef = useRef<HTMLSpanElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<MenuPlacement>({ side: 'bottom', offset: 0 });
  const titleId = useId();

  const setOpen = useCallback(
    (next: boolean) => {
      if (controlledOpen === undefined) setUncontrolledOpen(next);
      onOpenChange?.(next);
    },
    [controlledOpen, onOpenChange],
  );

  // Edge flipping and viewport clamping (MV-1): measure once per open,
  // before paint, so the menu never flashes on the wrong side. When neither
  // side holds the whole list, the roomier side wins and the list is pulled
  // back inside the viewport — no menu item may render off-screen. The
  // room is measured past the anchor gap on each side (the CSS offsets the
  // list by), so the clamped list's edge lands exactly on the viewport's
  // edge, never `gap` pixels past it.
  useLayoutEffect(() => {
    if (!open || !anchored || asSheet) return;
    const wrapper = wrapperRef.current;
    const list = listRef.current;
    if (!wrapper || !list) return;
    const wrapperRect = wrapper.getBoundingClientRect();
    setPlacement(
      menuPlacement(
        window.innerHeight - wrapperRect.bottom - MENU_GAP_BELOW,
        wrapperRect.top - MENU_GAP_ABOVE,
        list.offsetHeight,
      ),
    );
  }, [open, anchored, asSheet]);

  // Focus return (rev 11): on every close path — Escape, outside click,
  // item activation, unmount — focus goes back to where it was when the
  // menu opened, which is the trigger. The cleanup runs on close and on
  // unmount alike; the isConnected guard covers a page navigation that
  // removed the trigger.
  const previouslyFocused = useRef<Element | null>(null);
  useEffect(() => {
    if (!open) return;
    previouslyFocused.current = document.activeElement;
    return () => {
      const opener = previouslyFocused.current;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, [open]);

  // An open sheet is modal (the shell's Pages and Find sheets lock the
  // document scroll the same way): wheel and touch never chain to the
  // page behind. The class is defined in the design system's sheet.css.
  useEffect(() => {
    if (!asSheet || !open) return;
    document.documentElement.classList.add('pg-sheet-lock');
    return () => document.documentElement.classList.remove('pg-sheet-lock');
  }, [asSheet, open]);

  // Focus moves into the menu on open (the ARIA menu pattern). A region
  // keeps focus in the trigger — Find's field must keep the keystrokes.
  useEffect(() => {
    if (!open || contentRole !== 'menu') return;
    listRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [open, contentRole]);

  // Escape closes, a pointer down outside the trigger and the list
  // closes. Both listeners live only while the menu is open. Escape is
  // not stopped: no current call site nests a menu inside a dialog, and
  // Find's field relies on the same keydown to clear its query.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      const within =
        wrapperRef.current?.contains(target as Node) ?? false;
      if (!within) setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [open, setOpen]);

  // Roving focus: Arrow keys move between the items, Home and End jump to
  // the ends, Enter and Space choose (the browser's click), Tab closes —
  // a menu is not a tab stop (the ARIA menu pattern).
  const onListKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = listRef.current
      ? Array.from(listRef.current.querySelectorAll<HTMLElement>('[role="menuitem"]'))
      : [];
    if (items.length === 0) return;
    const current = items.indexOf(document.activeElement as HTMLElement);
    let next: number | null = null;
    if (event.key === 'ArrowDown') next = (current + 1) % items.length;
    if (event.key === 'ArrowUp') next = (current - 1 + items.length) % items.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = items.length - 1;
    if (event.key === 'Tab') {
      setOpen(false);
      return;
    }
    if (next === null) return;
    event.preventDefault();
    items[next]?.focus();
  };

  // Choosing an item closes the menu — the call site's onClick carries
  // only the action. Links count too (the account menu's pages, Find's
  // results), whatever the content role.
  const onListClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest('a, [role="menuitem"]')) {
      setOpen(false);
    }
  };

  const positioned = anchored && !asSheet;
  // The clamp (MV-1): pull the list's viewport edge inward by the offset
  // the placement measured. side 'bottom' anchors the list's top under the
  // trigger, so the pull is a negative top; side 'top' anchors its bottom
  // above the trigger, so the pull is a negative bottom.
  const clampStyle =
    positioned && placement.offset > 0
      ? placement.side === 'bottom'
        ? { top: `calc(100% + var(--space-2) - ${placement.offset}px)` }
        : { bottom: `calc(100% + var(--space-1) - ${placement.offset}px)` }
      : undefined;
  const listClasses = [
    positioned && placement.side === 'top' ? 'pg-menu--above' : undefined,
    contentClassName,
  ]
    .filter(Boolean)
    .join(' ');

  // The sheet's own CSS styles the items (.pg-phone-sheet .pg-menu-item);
  // the popover surface's border and padding are the desktop look only.
  // contentRole 'none' renders the content bare: a composite sheet body
  // (the account Menu sheet) owns its own menu runs, labels and person
  // block, which must not sit inside a single role="menu".
  const list = asSheet ? (
    <div
      ref={listRef}
      role={contentRole === 'none' ? undefined : contentRole}
      aria-label={contentRole === 'none' ? undefined : label}
      onKeyDown={contentRole === 'menu' ? onListKeyDown : undefined}
      onClick={onListClick}
    >
      {children}
    </div>
  ) : (
    <Menu
      role={contentRole}
      label={label}
      title={title}
      titleId={titleId}
      menuRef={listRef}
      className={listClasses || undefined}
      style={clampStyle}
      onKeyDown={contentRole === 'menu' ? onListKeyDown : undefined}
      onClick={onListClick}
    >
      {children}
    </Menu>
  );

  const triggerProps: MenuPopoverTriggerProps = {
    onClick: () => setOpen(!open),
    'aria-expanded': open,
    // A sheet opens a dialog (the prototypes draw aria-haspopup="dialog"
    // on the dock Menu button); a plain menu opens a menu; a region
    // (Find's results) is not a trigger's popup at all.
    'aria-haspopup': asSheet ? 'dialog' : contentRole === 'menu' ? 'menu' : undefined,
  };

  return (
    <span
      ref={wrapperRef}
      className={
        positioned
          ? `pg-menu-popover${stretch ? ' pg-menu-popover--stretch' : ''}`
          : undefined
      }
    >
      {trigger(triggerProps)}
      {open && asSheet ? (
        <>
          <div className="pg-scrim" aria-hidden="true" onClick={() => setOpen(false)} />
          <Sheet
            title={sheetTitle ?? title ?? 'Menu'}
            position="bottom"
            grab={sheetGrab}
            onClose={() => setOpen(false)}
          >
            {list}
          </Sheet>
        </>
      ) : null}
      {open && !asSheet ? list : null}
    </span>
  );
}
