'use client';

import { useState, type ReactNode } from 'react';
import { AccountTrigger } from '../../../design/system/components/AccountTrigger';
import { AmiStatus } from '../../../design/system/components/AmiStatus';
import { Brand } from '../../../design/system/components/Brand';
import { Menu, MenuItem, MenuLabel, MenuSublabel } from '../../../design/system/components/Menu';
import { SideFind } from '../../../design/system/components/SideFind';
import { SideItem } from '../../../design/system/components/SideItem';
import { DEMO_PERSON, type ShellPerson } from './account';
import {
  NAV_VIEWS,
  PIGEONHOLES,
  amiStatusDetail,
  liveView,
  markerForSlug,
  sidebarAmiPaused,
} from './navigation';
import { RenameWorkspaceDialog } from './RenameWorkspaceDialog';
import { Marker } from '../../../design/system/components/Marker';
import type { ShellSidebarCounts } from './AppShell';
import './shell.css';

export type SidebarActiveView = 'inbox' | 'flocks' | 'ami' | 'connectors' | 'none';

export interface SidebarProps {
  activeView: SidebarActiveView;
  activePigeonholeSlug?: string;
  /** Destroys the session; supplied by the app layer (ui imports no layers). */
  onSignOut: () => Promise<void>;
  /** Live workspace counts (W-13); without it the demo numbers show. */
  counts?: ShellSidebarCounts;
  /** Find with results (W-19); without it the idle field shows. */
  find?: ReactNode;
  /** The signed-in session person; without it the demo person shows. */
  person?: ShellPerson;
  /** Resumes Ami from the paused status line (W-43). */
  onResumeAmi?: () => Promise<void>;
  /** Renames the workspace from the account menu's dialog (W-49). */
  onRenameWorkspace?: (name: string) => Promise<{ error?: string }>;
}

/**
 * The desktop ink sidebar, in the prototypes' order: brand, Find, the four
 * views, the pigeonholes with the new-pigeonhole row, the Ami status line,
 * Feedback, and the account trigger with its menu. Same destinations and
 * words as the prototypes.
 */
export function Sidebar({
  activeView,
  activePigeonholeSlug,
  onSignOut,
  counts,
  find,
  person,
  onResumeAmi,
  onRenameWorkspace,
}: SidebarProps) {
  // The signed-in person; DEMO_PERSON only when no session person was
  // passed (shell previews), the Bird Seed demo workspace's Wren (Q-6).
  const me = person ?? DEMO_PERSON;

  // The open hole drives the Ami status line (T5 anomaly a): a hole whose
  // autonomy pauses Ami shows the paused state from the same rows the
  // conversation page reads. The demo holes are all draft-allowed.
  const activeHole = counts?.holes.find((hole) => hole.slug === activePigeonholeSlug);

  const [accountOpen, setAccountOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);

  return (
    <aside className="shell-side">
      <Brand href="/inbox/all" />
      {find ?? <SideFind placeholder="Find" />}
      <nav aria-label="Views">
        {NAV_VIEWS.map((view) => {
          // Live counts replace the demo numbers on every view (W-63),
          // not just the Inbox; without counts (shell previews) the
          // prototype's static words show.
          const live = counts ? liveView(view.name, counts) : null;
          return (
            <SideItem
              key={view.href}
              href={view.href}
              label={live?.label ?? view.label}
              current={view.name.toLowerCase() === activeView}
              count={live?.count ?? view.count}
            >
              {view.name}
            </SideItem>
          );
        })}
      </nav>
      <nav aria-label="Pigeonholes">
        <h2 className="side-head">
          <span>Pigeonholes</span>
          <a href="/pigeonhole-settings" aria-label="Edit pigeonholes">
            Edit
          </a>
        </h2>
        {/* The workspace's own holes, even when it has none yet; the demo's
            list shows only in previews that pass no counts (W-63). */}
        {(counts
          ? counts.holes
          : PIGEONHOLES.map((hole) => ({
              id: hole.slug,
              name: hole.name,
              slug: hole.slug,
              open: hole.openCount,
            }))
        ).map((hole) => (
          <SideItem
            key={hole.id}
            kind="pigeonhole"
            href={`/inbox/${hole.slug}`}
            label={`${hole.name}, ${hole.open} open`}
            current={hole.slug === activePigeonholeSlug}
            marker={<Marker kind={markerForSlug(hole.slug)} />}
            count={String(hole.open)}
          >
            {hole.name}
          </SideItem>
        ))}
        <SideItem kind="pigeonhole" href="/pigeonhole-settings?new=1" label="New pigeonhole">
          <span className="side-new-mark" aria-hidden="true">
            +
          </span>
          New pigeonhole
        </SideItem>
      </nav>
      {/* The status line's numbers come from the workspace's own day
          (W-63); the prototype's "38 answered alone today" shows only in
<<<<<<< HEAD
          previews that pass no counts. On a pigeonhole whose autonomy
          pauses Ami, the line reads paused — derived from the same hole
          row the conversation page reads, one source of truth (T5 anomaly
          a). */}
      <AmiStatus
        state={counts && activeHole && !activeHole.amiMayDraft ? 'paused' : 'working'}
        detail={
          counts
            ? activeHole && !activeHole.amiMayDraft
              ? sidebarAmiPaused(activeHole.name)
              : amiStatusDetail(counts)
            : '38 answered alone today. 6 drafts wait for you.'
        }
      />
=======
          previews that pass no counts. A paused workspace shows "Ami is
          paused" with its resume action (W-43). */}
      {counts?.amiPaused ? (
        <AmiStatus
          state="paused"
          detail="Messages are still sorted, and nothing is drafted or sent."
          resumeLabel={onResumeAmi ? 'Resume Ami' : undefined}
          onResume={onResumeAmi}
        />
      ) : (
        <AmiStatus
          state="working"
          detail={
            counts ? amiStatusDetail(counts) : '38 answered alone today. 6 drafts wait for you.'
          }
        />
      )}
>>>>>>> 088b274 (feat(ami): build the Ami screen and pigeonhole settings (T6))
      <SideItem href="/feedback" label="Feedback, 0 open" count="0">
        Feedback
      </SideItem>
      <div className="shell-me">
        <AccountTrigger
          name={me.name}
          subtitle={me.subtitle}
          initials={me.initials}
          fill={me.avatarFill}
          ink={me.avatarInk}
          expanded={accountOpen}
          onClick={() => setAccountOpen((open) => !open)}
        />
        {accountOpen ? (
          <AccountMenu
            person={me}
            onClose={() => setAccountOpen(false)}
            onSignOut={onSignOut}
            onRename={onRenameWorkspace ? () => setRenaming(true) : undefined}
          />
        ) : null}
      </div>
      {renaming && onRenameWorkspace ? (
        <RenameWorkspaceDialog
          currentName={me.workspace}
          rename={onRenameWorkspace}
          onClose={() => setRenaming(false)}
        />
      ) : null}
    </aside>
  );
}

/**
 * The account menu, its items and words exactly as the prototypes draw it
 * (team.html, answer.html): the person's name over their workspace, then
 * Team, Billing, Replay setup, Rename workspace, Sign out.
 */
function AccountMenu({
  person,
  onClose,
  onSignOut,
  onRename,
}: {
  person: ShellPerson;
  onClose: () => void;
  onSignOut: () => Promise<void>;
  /** Opens the rename dialog; absent in previews without the action. */
  onRename?: () => void;
}) {
  return (
    <div className="shell-menu-anchor">
      <Menu label={`${person.name}, account menu`}>
        <MenuLabel>
          {person.name}
          <MenuSublabel>{person.workspace}</MenuSublabel>
        </MenuLabel>
        <MenuItem href="/team">Team</MenuItem>
        <MenuItem href="/billing">Billing</MenuItem>
        <MenuItem href="/onboarding?replay=1">Replay setup</MenuItem>
        <MenuItem onClick={onRename ?? onClose}>Rename workspace</MenuItem>
        <MenuItem onClick={onSignOut}>Sign out</MenuItem>
      </Menu>
    </div>
  );
}
