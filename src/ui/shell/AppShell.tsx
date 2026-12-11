import type { ReactNode } from 'react';

import { Brand } from '@design/components/Brand';
import { PhoneFrame } from './PhoneFrame';
import { Sidebar } from './Sidebar';
import { ShellCountsSlot, type ShellCountsValue } from './ShellCounts';
import { currentPigeonholeSlug } from './navigation';
import type { ShellPerson } from './account';
import type { SidebarActiveView } from './Sidebar';
import type { ActionResult } from '@/core/shared/action-result';
import './shell.css';

export type { SidebarActiveView } from './Sidebar';
export type { ShellSidebarCounts } from './navigation';

export interface AppShellProps {
  /** The pathname from the page, so the shell can mark the current item. */
  pathname: string;
  /** Destroys the session; supplied by the app layer (ui imports no layers). */
  onSignOut: () => Promise<void>;
  /**
   * The workspace's live counts (W-13), or the promise for them:
   * the layout streams the reads, this boundary suspends on them, so the
   * page's own content renders while the sidebar finishes. Without it the
   * demo numbers show.
   */
  sidebar?: ShellCountsValue;
  /** Find's results panel, replacing the idle sidebar field. */
  find?: ReactNode;
  /** Find's results for the phone sheet, replacing its placeholder copy. */
  findSheet?: ReactNode;
  /** The signed-in session person (W-76's frame shows who is signed in). */
  person?: ShellPerson;
  /** Resumes Ami from the paused status line and the menus (W-43). */
  onResumeAmi?: () => Promise<ActionResult<null>>;
  /** Renames the workspace from either menu's dialog (W-49). */
  onRenameWorkspace?: (name: string) => Promise<ActionResult<null>>;
  children: ReactNode;
}

/**
 * Which sidebar view a pathname opens, for the current-item marker.
 */
function activeView(pathname: string): SidebarActiveView {
  if (pathname.startsWith('/inbox')) return 'inbox';
  if (pathname.startsWith('/flocks')) return 'flocks';
  if (pathname.startsWith('/ami')) return 'ami';
  if (pathname.startsWith('/connectors')) return 'connectors';
  return 'none';
}

/**
 * The signed-in frame every Pigeon page sits in: the ink sidebar with Find,
 * views, pigeonholes, the Ami status line and the account menu at 800px and
 * up; the phone bar (brand, centered Pages) and the Find and Menu dock below
 * it. The menus hold the same destinations at both widths.
 *
 * The live sidebar counts arrive as a promise from the layout and
 * resolve inside Suspense boundaries — one around the desktop sidebar, one
 * inside the phone sheets — so the page's own content streams first.
 */
export function AppShell({
  pathname,
  onSignOut,
  sidebar,
  find,
  findSheet,
  person,
  onResumeAmi,
  onRenameWorkspace,
  children,
}: AppShellProps) {
  const view = activeView(pathname);
  const hole = currentPigeonholeSlug(pathname);

  return (
    <div className="shell">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <ShellCountsSlot counts={sidebar} fallback={<SidebarFallback />}>
        {(counts) => (
          <Sidebar
            activeView={view}
            activePigeonholeSlug={hole}
            onSignOut={onSignOut}
            counts={counts}
            find={find}
            person={person}
            pathname={pathname}
            onResumeAmi={onResumeAmi}
            onRenameWorkspace={onRenameWorkspace}
          />
        )}
      </ShellCountsSlot>
      <PhoneFrame
        activeView={view}
        activePigeonholeSlug={hole}
        onSignOut={onSignOut}
        counts={sidebar}
        findSheet={findSheet}
        person={person}
        pathname={pathname}
        onResumeAmi={onResumeAmi}
        onRenameWorkspace={onRenameWorkspace}
      />
      <main
        className="shell-main"
        id="main"
        // The axe scrollable-region-focusable remedy (the re-walk's F-F,
        // serious): on long pages .shell-main is the scroll container, and
        // a scrollable region a keyboard user cannot reach is a violation.
        // tabindex 0 makes it focusable; the label names the landmark the
        // skip link already targets.
        tabIndex={0}
        aria-label="Main content"
      >
        {children}
      </main>
    </div>
  );
}

/**
 * The sidebar's streaming placeholder: the brand renders immediately and the
 * lists land with the counts reads. A lie-free skeleton — no fake rows to
 * flash and be replaced.
 */
function SidebarFallback() {
  return (
    <aside className="shell-side" aria-hidden="true">
      <Brand href="/inbox/all" />
    </aside>
  );
}
