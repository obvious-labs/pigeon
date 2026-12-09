'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Avatar } from '../../../design/system/components/Avatar';
import { AmiStatus } from '../../../design/system/components/AmiStatus';
import { Brand } from '../../../design/system/components/Brand';
import { Button } from '../../../design/system/components/Button';
import { MenuItem } from '../../../design/system/components/Menu';
import { Marker } from '../../../design/system/components/Marker';
import { DEMO_PERSON, type ShellPerson } from './account';
import { NAV_VIEWS, PIGEONHOLES, liveView, markerForSlug } from './navigation';
import { RenameWorkspaceDialog } from './RenameWorkspaceDialog';
import type { ShellSidebarCounts } from './AppShell';
import './shell.css';

export interface PagesSheetProps {
  /** Live workspace counts (W-13); without it the demo numbers show. */
  counts?: ShellSidebarCounts;
  /** Resumes Ami from the paused status line (W-43). */
  onResumeAmi?: () => Promise<void>;
  onClose: () => void;
}

/**
 * The Pages sheet, over the top bar: the same views, pigeonholes and words
 * as the desktop sidebar, in the same order. Exported so the drawer
 * structure guard test can pin its menu roles without opening the sheet.
 */
export function PagesSheet({ counts, onResumeAmi, onClose }: PagesSheetProps) {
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
          <CloseIcon />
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
            // previews-only fallback.
            const live = counts ? liveView(view.name, counts)?.count : null;
            return (
              <MenuItem key={view.href} href={view.href}>
                <span>{view.name}</span>
                <span className="phone-menu-count">{live ?? view.count}</span>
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
            <MenuItem key={hole.id} href={`/inbox/${hole.slug}`}>
              <Marker kind={markerForSlug(hole.slug)} />
              {hole.name}
              <span className="phone-menu-count">{hole.open}</span>
            </MenuItem>
          ))}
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
  onClose: () => void;
}

/**
 * The Menu sheet, over the bottom dock: the account items. Exported for
 * the same guard test as PagesSheet.
 */
export function MenuSheet({ person, onSignOut, onRename, onClose }: MenuSheetProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      data-state="open"
      className="sheet sheet--bottom"
      aria-label="Menu"
    >
      <div className="sheet-head">
        <span className="sheet-grab" aria-hidden="true" />
        <h2 className="sheet-title">Menu</h2>
        <button type="button" className="sheet-close" aria-label="Close" onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      <h3 className="sheet-label">Workspace</h3>
      <div role="menu">
        <MenuItem href="/feedback">
          <span>Feedback</span>
          <span className="phone-menu-count">0</span>
        </MenuItem>
        <MenuItem href="/team">Team</MenuItem>
        <MenuItem href="/billing">Billing</MenuItem>
        <MenuItem href="/onboarding?replay=1">Replay setup</MenuItem>
      </div>
      <h3 className="sheet-label">Account</h3>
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
      <div role="menu">
        <MenuItem onClick={onRename ?? onClose}>Rename workspace</MenuItem>
        <MenuItem onClick={onSignOut}>Sign out</MenuItem>
      </div>
    </div>
  );
}

type Sheet = 'pages' | 'menu' | 'find' | null;

function CloseIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
    >
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 6l4 4 4-4" />
    </svg>
  );
}

function MenuBarsIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
    >
      <path d="M3 4.5h10M3 8h10M3 11.5h10" />
    </svg>
  );
}

function FindIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    >
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.5 10.5 L14 14" />
    </svg>
  );
}

/**
 * The phone frame (below 800px): the ink top bar with the brand and the
 * centered Pages button; the bottom dock with Find and Menu; the two sheets
 * that hold the SAME views, pigeonholes and account items as the desktop
 * sidebar, in the same order and with the same words.
 */
export interface PhoneFrameProps {
  /** Destroys the session; supplied by the app layer (ui imports no layers). */
  onSignOut: () => Promise<void>;
  /** Live workspace counts (W-13); without it the demo numbers show. */
  counts?: ShellSidebarCounts;
  /** Find's results for the sheet (W-19); without it the placeholder shows. */
  findSheet?: ReactNode;
  /** The signed-in session person; without it the demo person shows. */
  person?: ShellPerson;
  /** Resumes Ami from the paused status in the Pages sheet (W-43). */
  onResumeAmi?: () => Promise<void>;
  /** Renames the workspace from the Menu sheet's dialog (W-49). */
  onRenameWorkspace?: (name: string) => Promise<{ error?: string }>;
}

export function PhoneFrame({
  onSignOut,
  counts,
  findSheet,
  person,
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
      <div className="phone-bar">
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
          <ChevronIcon />
        </button>
      </div>

      <div className="phone-dock">
        <button
          type="button"
          className="phone-find"
          aria-haspopup="dialog"
          aria-expanded={sheet === 'find'}
          onClick={() => openSheet('find')}
        >
          <FindIcon />
          Find
          <span className="phone-find-hint" aria-hidden="true">
            conversations, messages, pages
          </span>
        </button>
        <Button tone="secondary" onClick={() => openSheet('menu')}>
          <MenuBarsIcon />
          Menu
        </Button>
      </div>

      {sheet ? <div className="scrim" data-state="open" onClick={close} /> : null}

      {sheet === 'pages' ? (
        <PagesSheet counts={counts} onResumeAmi={onResumeAmi} onClose={close} />
      ) : null}

      {sheet === 'menu' ? (
        <MenuSheet
          person={me}
          onSignOut={onSignOut}
          onRename={
            onRenameWorkspace
              ? () => {
                  close();
                  setRenaming(true);
                }
              : undefined
          }
          onClose={close}
        />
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
              <CloseIcon />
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
