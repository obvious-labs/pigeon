import type { Metadata } from 'next';

import { readAuthSession } from '@/auth/session';

import AppLayout from './(app)/layout';
import AppNotFound from './(app)/not-found';
import { NotFoundScreen } from './(site)/_components/NotFoundScreen';

export const metadata: Metadata = {
  title: { absolute: 'Page not found · Pigeon' },
};

/**
 * The 404 for every unknown path (P-9). Next resolves unknown top-level
 * routes against this root not-found, not the route group's. Both sessions
 * see the same NotFound screen — the site 404's words and spacing (S-4):
 * signed out it draws the document frame around it; signed in it draws
 * inside the app shell, in the shell's PageShell. The (app) layout is the
 * one place the shell's data is already assembled, so it renders around the
 * group's screen.
 */
export default async function NotFoundRoute() {
  const session = await readAuthSession();
  if (!session) {
    return <NotFoundScreen />;
  }
  return (
    <AppLayout>
      <AppNotFound />
    </AppLayout>
  );
}
