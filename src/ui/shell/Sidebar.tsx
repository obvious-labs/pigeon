'use client';

import { useState, type ReactNode } from 'react';
import { AccountTrigger } from '@design/components/AccountTrigger';
import { AmiStatus } from '@design/components/AmiStatus';
import { Brand } from '@design/components/Brand';
import { MenuPopover, MenuItem, MenuLabel, MenuSublabel } from '@design/components/Menu';
import { SideFind } from '@design/components/SideFind';
import { SideItem } from '@design/components/SideItem';
import { DEMO_PERSON, type ShellPerson } from './account';
import {
  AMI_READY_DETAIL,
  AMI_READY_TITLE,
  NAV_VIEWS,
  PIGEONHOLES,
  amiStatusDetail,
  holeCountWords,
  liveView,
  markerForSlug,
  sidebarAmiPaused,
} from './navigation';
import { RenameWorkspaceDialog } from './RenameWorkspaceDialog';
import { Marker } from '@design/components/Marker';
import type { ActionResult } from '@/core/shared/action-result';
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
  onResumeAmi?: () => Promise<ActionResult<null>>;
  /** Renames the workspace from the account menu's dialog (W-49). */
  onRenameWorkspace?: (name: string) => Promise<ActionResult<null>>;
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

  const [renaming, setRenaming] = useState(false);

  return (
    <aside className="shell-side">
      {/* Sticky shell (Dec 10 build-owner request): the brand and the account
          trigger stay pinned while the middle — Find, views, pigeonholes, the
          Ami status line, Feedback — scrolls in .shell-side-scroll. The
          account menu's popover anchors here, outside the scroll region, so
          the region's overflow can never clip it. */}
      <Brand href="/inbox/all" />
      <div className="shell-side-scroll">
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
              current={hole.slug === activePigeonholeSlug}
              marker={<Marker kind={markerForSlug(hole.slug)} />}
              count={holeCountWords(hole.open, counts?.firstDay)}
            >
              {hole.name}
            </SideItem>
          ))}
          <SideItem kind="pigeonhole" new href="/pigeonhole-settings?new=1">
            <span className="side-new-mark" aria-hidden="true">
              +
            </span>
            New pigeonhole
          </SideItem>
        </nav>
        {/* The status line's numbers come from the workspace's own day
          (W-63); the prototype's "38 answered alone today" shows only in
          previews that pass no counts. A paused workspace shows "Ami is
          paused" with its resume action (W-43). On a pigeonhole whose
          autonomy pauses Ami, the line reads paused — derived from the same
          hole row the conversation page reads, one source of truth (T5
          anomaly a). The workspace pause wins when both apply. */}
        {counts?.amiPaused ? (
          <AmiStatus
            state="paused"
            detail="Messages are still sorted, and nothing is drafted or sent."
            resumeLabel={onResumeAmi ? 'Resume Ami' : undefined}
            onResume={onResumeAmi}
          />
        ) : (
          <AmiStatus
            state={counts && activeHole && !activeHole.amiMayDraft ? 'paused' : 'working'}
            title={counts?.firstDay ? AMI_READY_TITLE : undefined}
            detail={
              counts
                ? counts.firstDay
                  ? AMI_READY_DETAIL
                  : activeHole && !activeHole.amiMayDraft
                    ? sidebarAmiPaused(activeHole.name)
                    : amiStatusDetail(counts)
                : '38 answered alone today. 6 drafts wait for you.'
            }
          />
        )}
        <SideItem href="/feedback" count="0">
          Feedback
        </SideItem>
      </div>
      <div className="shell-me">
        <MenuPopover
          stretch
          label={`${me.name}, account menu`}
          trigger={(props) => (
            <AccountTrigger
              name={me.name}
              subtitle={me.subtitle}
              initials={me.initials}
              fill={me.avatarFill}
              ink={me.avatarInk}
              expanded={props['aria-expanded']}
              onClick={props.onClick}
            />
          )}
        >
          <AccountMenu
            person={me}
            onSignOut={onSignOut}
            onRename={onRenameWorkspace ? () => setRenaming(true) : undefined}
          />
        </MenuPopover>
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
 * The account menu's items and words exactly as the prototypes draw them
 * (team.html, answer.html): the person's name over their workspace, then
 * Team, Billing, Replay setup, Rename workspace, Sign out. Open/close,
 * Escape, outside click, keyboard and focus return belong to the
 * MenuPopover around it.
 */
function AccountMenu({
  person,
  onSignOut,
  onRename,
}: {
  person: ShellPerson;
  onSignOut: () => Promise<void>;
  /** Opens the rename dialog; absent in previews without the action. */
  onRename?: () => void;
}) {
  return (
    <>
      <MenuLabel>
        {person.name}
        <MenuSublabel>{person.workspace}</MenuSublabel>
      </MenuLabel>
      <MenuItem href="/team">Team</MenuItem>
      <MenuItem href="/billing">Billing</MenuItem>
      <MenuItem href="/onboarding?replay=1">Replay setup</MenuItem>
      <MenuItem onClick={onRename}>Rename workspace</MenuItem>
      <MenuItem onClick={onSignOut}>Sign out</MenuItem>
    </>
  );
}
