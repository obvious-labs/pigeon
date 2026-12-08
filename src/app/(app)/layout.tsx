import type { ReactNode } from 'react';
import { ShellFrame } from '@/ui/shell/ShellFrame';

/**
 * The signed-in app shell wraps the app route group only. Public pages live
 * in the (site) group, whose layout renders no shell markup (T1 P-1).
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  return <ShellFrame>{children}</ShellFrame>;
}
