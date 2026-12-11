'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Avatar } from '@design/components/Avatar';
import { AmiStatus } from '@design/components/AmiStatus';
import { Brand } from '@design/components/Brand';
import { Button } from '@design/components/Button';
import { Icon } from '@design/components/Icon';
import { MenuPopover, MenuItem } from '@design/components/Menu';
import { Marker } from '@design/components/Marker';
import { DEMO_PERSON, type ShellPerson } from './account';
import type { AccountMenuActions } from './account-menu';
import { AccountRunItems, WorkspaceMenuItems } from './account-menu';
import { NAV_VIEWS, PIGEONHOLES, liveView, markerForSlug } from './navigation';
import { ShellCountsSlot, type ShellCountsValue } from './ShellCounts';
import { RenameWorkspaceDialog } from './RenameWorkspaceDialog';
import type { ShellSidebarCounts } from './AppShell';
import type { SidebarActiveView } from './Sidebar';
import type { ActionResult } from '@/core/shared/action-result';
import './shell.css';

export interface PagesSheetProps {
  /** The sidebar's current view, for the "you are here" mark (D-27). */
  activeView: SidebarActiveView;
  /** The open pigeonhole's slug, for the same mark (D-27). */
  activePigeonholeSlug?: string;
  /** Live workspace counts (W-13); without it the demo numbers show. */
  counts?: ShellSidebarCounts;
  /** Resumes Ami from the paused status line (W-43). */
  onResumeAmi?: () => Promise<ActionResult<null>>;
  onClose: () => void;
}

/**
 * The Pages sheet, over the top bar: the same views, pigeonholes and words
 * as the desktop sidebar, in the same order. The current view and pigeonhole
 * carry the "you are here" mark (aria-current, D-27), the counts sit in the
 * mono count font, and "New pigeonhole" closes the list like the desktop
 * sidebar's row. Exported so the drawer structure guard test can pin its
 * menu roles without opening the sheet.
 */
export function PagesSheet({
  activeView,
  activePigeonholeSlug,
  counts,
  onResumeAmi,
  onClose,
}: PagesSheetProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      data-state="open"
      className="sheet sheet--top"
      aria-label="Pages"
    >
      <div className="sheet-head">
        <h2 className="sheet-title">Pages</h2>
        <button type="button" className="sheet-close" aria-label="Close" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      <nav aria-label="Views">
        <span className="sheet-label" aria-hidden="true">
          Views
        </span>
        {/* Every menuitem needs a menu parent (axe aria-required-parent,
            critical): the container role wraps each item run. */}
        <div role="menu">
          {NAV_VIEWS.map((view) => {
            // Live counts on every view (W-63); demo numbers are the
            // previews-only fallback. The current view is marked the way
            // the desktop sidebar marks it (D-27).
            const live = counts ? liveView(view.name, counts)?.count : null;
            return (
              <MenuItem
                key={view.href}
                href={view.href}
                current={view.name.toLowerCase() === activeView}
              >
                {/* The Sidebar item pattern's truncation rule on the phone
                    sheet too: the name truncates on one line, the count
                    never wraps (shell.css, .phone-menu-*). */}
                <span className="phone-menu-name" title={view.name}>
                  {view.name}
                </span>
                {/* The mono count (answer.css .pg-phone-menu-count), the
                    same count font the desktop sidebar and the Menu sheet
                    use (D-27). */}
                <span className="pg-phone-menu-count">{live ?? view.count}</span>
              </MenuItem>
            );
          })}
        </div>
      </nav>
      <nav aria-label="Pigeonholes">
        <span className="sheet-label" aria-hidden="true">
          Pigeonholes
        </span>
        {/* The workspace's own holes, even when it has none yet (W-63). */}
        <div role="menu">
          {(counts
            ? counts.holes
            : PIGEONHOLES.map((hole) => ({
                id: hole.slug,
                name: hole.name,
                slug: hole.slug,
                open: hole.openCount,
              }))
          ).map((hole) => (
            <MenuItem
              key={hole.id}
              href={`/inbox/${hole.slug}`}
              current={hole.slug === activePigeonholeSlug}
            >
              <Marker kind={markerForSlug(hole.slug)} />
              {/* Same truncation rule as the desktop row: one line with an
                  ellipsis, the count one right-aligned line that never
                  wraps — the Urgent count stays visible at 390px. */}
              <span className="phone-menu-name" title={hole.name}>
                {hole.name}
              </span>
              <span className="pg-phone-menu-count">{hole.open}</span>
            </MenuItem>
          ))}
          {/* The desktop sidebar's closing row, here too (D-27): the +
              mark sits in the same 10px column as the holes' markers. */}
          <MenuItem href="/pigeonhole-settings?new=1">
            <span className="side-new-mark" aria-hidden="true">
              +
            </span>
            New pigeonhole
          </MenuItem>
          <MenuItem href="/pigeonhole-settings">Edit pigeonholes</MenuItem>
        </div>
      </nav>
      {/* A paused workspace shows the paused status with its resume
          action here too, so the phone sees "Ami is paused" on every
          screen (W-43). */}
      {counts?.amiPaused ? (
        <AmiStatus
          state="paused"
          detail="Messages are still sorted, and nothing is drafted or sent."
          resumeLabel={onResumeAmi ? 'Resume Ami' : undefined}
          onResume={onResumeAmi}
        />
      ) : null}
    </div>
  );
}

export interface MenuSheetProps {
  /** The signed-in session person; without it the demo person shows. */
  person: ShellPerson;
  /** Destroys the session (supplied by the app layer). */
  onSignOut: () => Promise<void>;
  /** Opens the rename dialog; absent in previews without the action. */
  onRename?: () => void;
  /** The page's pathname, so the sheet marks the current row (#267). */
  pathname?: string;
}

/**
 * The Menu sheet's body (answer.html #bottom-menu-phone), drawn from the
 * one account-menu list (D-25): the workspace run — Feedback, Team, Billing,
 * Replay setup, and now "Rename workspace", which renames the workspace and
 * is filed here on both surfaces — then the person card and the account run.
 * The sheet around it — head, grab handle, scrim, open/close, Escape,
 * outside click, focus return, scroll lock — belongs to the MenuPopover it
 * renders inside (contentRole "none": the body owns its own menu runs, so
 * the content must not sit inside a single role="menu").
 *
 * Because the content role is "none", the popover's focus-on-open effect
 * stands down; the body moves focus into its first item itself (D-26), the
 * way the desktop account menu opens on "Team". The popover still returns
 * focus to the Menu button on every close path. Exported for the same
 * structure guard test as PagesSheet.
 */
export function MenuSheet({ person, onSignOut, onRename, pathname }: MenuSheetProps) {
  const actions: AccountMenuActions = { onSignOut, onRename };
  const bodyRef = useRef<HTMLDivElement>(null);

  // Deferred one frame: the popover records "where focus was" in its own
  // mount effect, which runs after this child's — focusing synchronously
  // here would make the popover record the sheet's first item as the
  // opener and return focus to a node it then unmounts. One frame later,
  // the record holds the Menu button and the item still gets focus.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      bodyRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div ref={bodyRef}>
      <h3 className="pg-sheet-label">Workspace</h3>
      <div role="menu">{WorkspaceMenuItems(actions, pathname)}</div>
      <h3 className="pg-sheet-label">Account</h3>
      <div className="pg-me">
        <Avatar fill={person.avatarFill} ink={person.avatarInk}>
          {person.initials}
        </Avatar>
        <span className="pg-me-words">
          <b>{person.name}</b>
          <small>{person.subtitle}</small>
          <small className="pg-menu-sublabel">{person.workspace}</small>
        </span>
      </div>
      <div role="menu">{AccountRunItems(actions, pathname)}</div>
    </div>
  );
}

type Sheet = 'pages' | 'find' | null;

/**
 * Whether the dock must hide while a sheet is open (D-27): the Pages and
 * Find sheets end above the dock, whose buttons otherwise stay painted (and
 * dimmed) below the sheet. Pure, so the guard test pins it without a DOM.
 */
export function dockHiddenWhileSheetOpen(sheet: Sheet): boolean {
  return sheet === 'pages' || sheet === 'find';
}

/**
 * The phone frame (below 800px): the ink top bar with the brand and the
 * centered Pages button; the bottom dock with Find and Menu; the two sheets
 * that hold the SAME views, pigeonholes and account items as the desktop
 * sidebar, in the same order and with the same words.
 */
export interface PhoneFrameProps {
  /** The sidebar's current view; the Pages sheet marks it (D-27). */
  activeView: SidebarActiveView;
  /** The open pigeonhole's slug; the Pages sheet marks it (D-27). */
  activePigeonholeSlug?: string;
  /** Destroys the session; supplied by the app layer (ui imports no layers). */
  onSignOut: () => Promise<void>;
  /**
   * Live workspace counts (W-13), or the promise for them — the
   * Pages sheet suspends on it behind its own boundary, so the phone bar and
   * dock render immediately. Without it the demo numbers show.
   */
  counts?: ShellCountsValue;
  /** Find's results for the sheet (W-19); without it the placeholder shows. */
  findSheet?: ReactNode;
  /** The signed-in session person; without it the demo person shows. */
  person?: ShellPerson;
  /** The page's pathname, so the Menu sheet marks the current row (#267). */
  pathname?: string;
  /** Resumes Ami from the paused status in the Pages sheet (W-43). */
  onResumeAmi?: () => Promise<ActionResult<null>>;
  /** Renames the workspace from the Menu sheet's dialog (W-49). */
  onRenameWorkspace?: (name: string) => Promise<ActionResult<null>>;
}

export function PhoneFrame({
  activeView,
  activePigeonholeSlug,
  onSignOut,
  counts,
  findSheet,
  person,
  pathname,
  onResumeAmi,
  onRenameWorkspace,
}: PhoneFrameProps) {
  // The signed-in person; DEMO_PERSON only when no session person was
  // passed (shell previews), the Bird Seed demo workspace's Wren (Q-6).
  const me = person ?? DEMO_PERSON;
  const [sheet, setSheet] = useState<Sheet>(null);
  const [renaming, setRenaming] = useState(false);
  const previousActive = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && sheet) {
        setSheet(null);
        previousActive.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [sheet]);

  // An open sheet is modal (the answer prototype's sheet states render the
  // page behind inert): lock the document scroll so wheel and touch never
  // chain to the inbox behind. The sheet scrolls internally when its content
  // overflows. Removing the class on every close path — the close button,
  // the scrim tap, Escape, unmount — releases the lock with the scroll
  // position untouched, because overflow never moves the scroll offset.
  useEffect(() => {
    if (!sheet) return;
    document.documentElement.classList.add('pg-sheet-lock');
    return () => document.documentElement.classList.remove('pg-sheet-lock');
  }, [sheet]);

  const openSheet = (next: Exclude<Sheet, null>) => {
    previousActive.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSheet(next);
  };

  const close = () => {
    setSheet(null);
    previousActive.current?.focus();
  };

  return (
    <>
      <div className="phone-bar" role="banner">
        <span className="shell-brand-slot">
          <Brand href="/inbox/all" />
        </span>
        <button
          type="button"
          className="phone-pages"
          aria-haspopup="dialog"
          aria-expanded={sheet === 'pages'}
          onClick={() => openSheet('pages')}
        >
          Pages
          <Icon name="chevron-down" size={14} />
        </button>
      </div>

      <div
        className={dockHiddenWhileSheetOpen(sheet) ? 'phone-dock phone-dock--hidden' : 'phone-dock'}
      >
        <button
          type="button"
          className="phone-find"
          aria-haspopup="dialog"
          aria-expanded={sheet === 'find'}
          onClick={() => openSheet('find')}
        >
          <Icon name="find" size={14} />
          Find
          <span className="phone-find-hint" aria-hidden="true">
            conversations, messages, pages
          </span>
        </button>
        <MenuPopover
          sheet
          sheetTitle="Menu"
          sheetGrab
          contentRole="none"
          label="Menu"
          trigger={(props) => (
            <Button
              tone="secondary"
              aria-expanded={props['aria-expanded']}
              aria-haspopup={props['aria-haspopup']}
              onClick={props.onClick}
            >
              <Icon name="menu" />
              Menu
            </Button>
          )}
        >
          <MenuSheet
            person={me}
            onSignOut={onSignOut}
            onRename={onRenameWorkspace ? () => setRenaming(true) : undefined}
            pathname={pathname}
          />
        </MenuPopover>
      </div>

      {sheet ? <div className="scrim" data-state="open" onClick={close} /> : null}

      {sheet === 'pages' ? (
        <ShellCountsSlot counts={counts} fallback={null}>
          {(live) => (
            <PagesSheet
              activeView={activeView}
              activePigeonholeSlug={activePigeonholeSlug}
              counts={live}
              onResumeAmi={onResumeAmi}
              onClose={close}
            />
          )}
        </ShellCountsSlot>
      ) : null}

      {renaming && onRenameWorkspace ? (
        <RenameWorkspaceDialog
          currentName={me.workspace}
          rename={onRenameWorkspace}
          onClose={() => setRenaming(false)}
        />
      ) : null}

      {sheet === 'find' ? (
        <div
          role="dialog"
          aria-modal="true"
          data-state="open"
          className="sheet sheet--top"
          aria-label="Find"
        >
          <div className="sheet-head">
            <h2 className="sheet-title">Find</h2>
            <button type="button" className="sheet-close" aria-label="Close" onClick={close}>
              <Icon name="close" />
            </button>
          </div>
          {findSheet ?? (
            <p className="sheet-label">
              Find conversations, messages, pages. Search arrives with its package.
            </p>
          )}
        </div>
      ) : null}
    </>
  );
}
