'use client';

import { useState } from 'react';
import { AccountTrigger } from '../../../design/system/components/AccountTrigger';
import { AmiStatus } from '../../../design/system/components/AmiStatus';
import { Brand } from '../../../design/system/components/Brand';
import { Menu, MenuItem, MenuLabel, MenuSublabel } from '../../../design/system/components/Menu';
import { SideFind } from '../../../design/system/components/SideFind';
import { SideItem } from '../../../design/system/components/SideItem';
import { DEMO_PERSON } from './account';
import { NAV_VIEWS, PIGEONHOLES } from './navigation';
import type { MarkerKind } from '../../../design/system/components/Marker';
import { Marker } from '../../../design/system/components/Marker';
import './shell.css';

export type SidebarActiveView = 'inbox' | 'flocks' | 'ami' | 'connectors' | 'none';

export interface SidebarProps {
  activeView: SidebarActiveView;
  activePigeonholeSlug?: string;
  /** Destroys the session; supplied by the app layer (ui imports no layers). */
  onSignOut: () => Promise<void>;
}

/**
 * The desktop ink sidebar, in the prototypes' order: brand, Find, the four
 * views, the pigeonholes with the new-pigeonhole row, the Ami status line,
 * Feedback, and the account trigger with its menu. Same destinations and
 * words as the prototypes.
 */
export function Sidebar({ activeView, activePigeonholeSlug, onSignOut }: SidebarProps) {
  const [accountOpen, setAccountOpen] = useState(false);

  return (
    <aside className="shell-side">
      <Brand href="/inbox/all" />
      <SideFind placeholder="Find" />
      <nav aria-label="Views">
        {NAV_VIEWS.map((view) => (
          <SideItem
            key={view.href}
            href={view.href}
            label={view.label}
            current={view.name.toLowerCase() === activeView}
            count={view.count}
          >
            {view.name}
          </SideItem>
        ))}
      </nav>
      <nav aria-label="Pigeonholes">
        <h2 className="side-head">
          <span>Pigeonholes</span>
          <a href="/pigeonhole-settings" aria-label="Edit pigeonholes">
            Edit
          </a>
        </h2>
        {PIGEONHOLES.map((hole) => (
          <SideItem
            key={hole.slug}
            kind="pigeonhole"
            href={`/inbox/${hole.slug}`}
            label={`${hole.name}, ${hole.openCount} open`}
            current={hole.slug === activePigeonholeSlug}
            marker={<Marker kind={hole.marker as MarkerKind} />}
            count={String(hole.openCount)}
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
      <AmiStatus state="working" detail="38 answered alone today. 6 drafts wait for you." />
      <SideItem href="/feedback" label="Feedback, 0 open" count="0">
        Feedback
      </SideItem>
      <div className="shell-me">
        <AccountTrigger
          name={DEMO_PERSON.name}
          subtitle={DEMO_PERSON.role}
          initials={DEMO_PERSON.initials}
          fill={DEMO_PERSON.avatarFill}
          ink={DEMO_PERSON.avatarInk}
          expanded={accountOpen}
          onClick={() => setAccountOpen((open) => !open)}
        />
        {accountOpen ? (
          <AccountMenu onClose={() => setAccountOpen(false)} onSignOut={onSignOut} />
        ) : null}
      </div>
    </aside>
  );
}

/**
 * The account menu, its items and words exactly as the prototypes draw it
 * (team.html, answer.html): the person's name over their workspace, then
 * Team, Billing, Replay setup, Rename workspace, Sign out.
 */
function AccountMenu({
  onClose,
  onSignOut,
}: {
  onClose: () => void;
  onSignOut: () => Promise<void>;
}) {
  return (
    <div className="shell-menu-anchor">
      <Menu label={`${DEMO_PERSON.name}, account menu`}>
        <MenuLabel>
          {DEMO_PERSON.name}
          <MenuSublabel>{DEMO_PERSON.workspace}</MenuSublabel>
        </MenuLabel>
        <MenuItem href="/team">Team</MenuItem>
        <MenuItem href="/billing">Billing</MenuItem>
        <MenuItem href="/onboarding?replay=1">Replay setup</MenuItem>
        <MenuItem onClick={onClose}>Rename workspace</MenuItem>
        <MenuItem onClick={onSignOut}>Sign out</MenuItem>
      </Menu>
    </div>
  );
}
