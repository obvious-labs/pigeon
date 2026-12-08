'use client';

import { usePathname } from 'next/navigation';
import { AppShell } from './AppShell';
import type { ReactNode } from 'react';

/**
 * The client bridge between the App Router and the shell: layouts do not
 * receive the pathname, so this frame reads it and hands it to AppShell,
 * which marks the current sidebar item and pigeonhole.
 */
export function ShellFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return <AppShell pathname={pathname}>{children}</AppShell>;
}
