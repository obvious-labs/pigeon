import { MenuItem, MenuLabel, MenuSublabel } from '@design/components/Menu';
import type { ReactNode } from 'react';
import type { ShellPerson } from './account';

/**
 * The one account-menu list (D-25): the desktop account menu and the phone
 * Menu sheet draw the same items, in the same order, with the same words.
 * Feedback (count 0, the prototype's bottom-menu-phone words) belongs to
 * both surfaces, and "Rename workspace" is filed under the workspace run —
 * it renames the workspace, not the account.
 *
 * The runs: everything through "Rename workspace" is the workspace run;
 * "Sign out" is the account run. The desktop menu draws the runs flat under
 * the person label (team.html/answer.html); the phone Menu sheet draws them
 * under the WORKSPACE and ACCOUNT section labels with the person card above
 * the account run (answer.html #bottom-menu-phone).
 */
export interface AccountMenuItem {
  key: 'feedback' | 'team' | 'billing' | 'replay' | 'security' | 'rename' | 'signout';
  label: string;
  href?: string;
  count?: string;
  action?: 'rename' | 'signout';
}

export const ACCOUNT_MENU_ITEMS: AccountMenuItem[] = [
  { key: 'feedback', label: 'Feedback', href: '/feedback', count: '0' },
  { key: 'team', label: 'Team', href: '/team' },
  { key: 'billing', label: 'Billing', href: '/billing' },
  { key: 'replay', label: 'Replay setup', href: '/onboarding?replay=1' },
  { key: 'rename', label: 'Rename workspace', action: 'rename' },
  // The person's own account security (issue #330): two-step verification
  // and the sessions they hold.
  { key: 'security', label: 'Sign-in and sessions', href: '/settings/security' },
  { key: 'signout', label: 'Sign out', action: 'signout' },
];

/** The workspace run: everything through "Rename workspace". */
export const WORKSPACE_MENU_ITEMS = ACCOUNT_MENU_ITEMS.filter(
  (item) => item.key !== 'security' && item.action !== 'signout',
);

/** The account run: "Sign-in and sessions" and "Sign out". */
const ACCOUNT_RUN_ITEMS = ACCOUNT_MENU_ITEMS.filter(
  (item) => item.key === 'security' || item.action === 'signout',
);

export interface AccountMenuActions {
  /** Opens the rename dialog; absent in previews without the action. */
  onRename?: () => void;
  /** Destroys the session. */
  onSignOut: () => Promise<void>;
}

/**
 * Which account-menu item the pathname opens, for the current-row mark
 * (#267): the menu pairs the page you are on with the ground text, so the
 * mark follows the recorded decision (answer.html #live-pages) —
 * aria-current plus the raised row, never a separate style.
 */
function currentKey(pathname: string | undefined): AccountMenuItem['key'] | null {
  if (!pathname) return null;
  if (pathname.startsWith('/feedback')) return 'feedback';
  if (pathname.startsWith('/team')) return 'team';
  if (pathname.startsWith('/billing')) return 'billing';
  if (pathname.startsWith('/onboarding')) return 'replay';
  // The security page marks the "Sign-in and sessions" row before the
  // /settings prefix is considered: it lives under /settings but is not
  // the Rename workspace page (issue #330).
  if (pathname.startsWith('/settings/security')) return 'security';
  // /settings is the Rename workspace page (W-49): a button row that opens
  // the same dialog, so the current-page mark rides MenuItem's button
  // variant — menu.css keys the current-row styling on aria-current, not
  // on the element type (#267).
  if (pathname.startsWith('/settings')) return 'rename';
  return null;
}

function itemNode(
  item: AccountMenuItem,
  actions: AccountMenuActions,
  current: AccountMenuItem['key'] | null,
): ReactNode {
  const children =
    item.count !== undefined ? (
      <>
        {item.label}
        <span className="pg-phone-menu-count">{item.count}</span>
      </>
    ) : (
      item.label
    );
  return (
    <MenuItem
      key={item.key}
      href={item.href}
      current={item.key === current}
      onClick={
        item.action === 'rename'
          ? actions.onRename
          : item.action === 'signout'
            ? () => actions.onSignOut()
            : undefined
      }
    >
      {children}
    </MenuItem>
  );
}

/** The workspace run's items, from the one list. */
export function WorkspaceMenuItems(actions: AccountMenuActions, pathname?: string): ReactNode {
  const current = currentKey(pathname);
  return WORKSPACE_MENU_ITEMS.map((item) => itemNode(item, actions, current));
}

/** The account run's items, from the one list. */
export function AccountRunItems(actions: AccountMenuActions, pathname?: string): ReactNode {
  const current = currentKey(pathname);
  return ACCOUNT_RUN_ITEMS.map((item) => itemNode(item, actions, current));
}

/**
 * The desktop account menu's body: the person's name over their workspace,
 * then the one list (D-25). Open/close, Escape, outside click, keyboard and
 * focus return belong to the MenuPopover around it.
 */
export function AccountMenuBody({
  person,
  actions,
  pathname,
}: {
  person: ShellPerson;
  actions: AccountMenuActions;
  /** The page's pathname, so the current row is marked (#267). */
  pathname?: string;
}) {
  return (
    <>
      <MenuLabel>
        {person.name}
        <MenuSublabel>{person.workspace}</MenuSublabel>
      </MenuLabel>
      {WorkspaceMenuItems(actions, pathname)}
      {AccountRunItems(actions, pathname)}
    </>
  );
}
