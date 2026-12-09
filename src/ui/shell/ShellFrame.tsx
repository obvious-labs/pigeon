'use client';

import { usePathname } from 'next/navigation';
import { AppLinkProvider } from '../app-link';
import { AppShell } from './AppShell';
import type { AppShellProps } from './AppShell';
import type { ShellPerson } from './account';
import type { ReactNode } from 'react';
import type { ActionResult } from '@/core/shared/action-result';

/**
 * The client bridge between the App Router and the shell: layouts do not
 * receive the pathname, so this frame reads it and hands it to AppShell,
 * which marks the current sidebar item and pigeonhole. It mounts the app's
 * link provider (OD10-07), so every design-system link in the shell and its
 * screens client-navigates through next/link. `onSignOut` arrives from the
 * app layout as a server action; after it resolves the frame does a full
 * navigation to /sign-in so no cached app view survives the session (W-11:
 * the back button must not resurrect the inbox). The shell's other
 * workspace actions — resume Ami (W-43) and rename the workspace (W-49) —
 * arrive the same way, so both menus work at both widths.
 */
export function ShellFrame({
  children,
  onSignOut,
  sidebar,
  find,
  findSheet,
  person,
  onResumeAmi,
  onRenameWorkspace,
}: {
  children: ReactNode;
  onSignOut: () => Promise<void>;
  sidebar?: AppShellProps['sidebar'];
  find?: ReactNode;
  findSheet?: ReactNode;
  person?: ShellPerson;
  onResumeAmi?: () => Promise<ActionResult<null>>;
  onRenameWorkspace?: (name: string) => Promise<ActionResult<null>>;
}) {
  const pathname = usePathname();
  const signOutAndLeave = () =>
    onSignOut().then(() => {
      window.location.assign('/sign-in');
    });

  return (
    <AppLinkProvider>
      <AppShell
        pathname={pathname}
        onSignOut={signOutAndLeave}
        sidebar={sidebar}
        find={find}
        findSheet={findSheet}
        person={person}
        onResumeAmi={onResumeAmi}
        onRenameWorkspace={onRenameWorkspace}
      >
        {children}
      </AppShell>
    </AppLinkProvider>
  );
}
