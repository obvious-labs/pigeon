import type { ReactNode } from 'react';
import { ShellFrame } from '@/ui/shell/ShellFrame';
import { requireAuthSession } from '@/auth/session';
import { signOutAction } from './sign-out-action';

/**
 * The signed-in app shell wraps the app route group only. Public pages live
 * in the (site) group, whose layout renders no shell markup (T1 P-1). The
 * session is re-checked server-side here on every request — the proxy guard
 * rejects requests without a cookie; this rejects requests whose cookie does
 * not resolve to a real session (W-10's signed-out half).
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  await requireAuthSession();
  return (
    <ShellFrame onSignOut={signOutAction}>{children}</ShellFrame>
  );
}
