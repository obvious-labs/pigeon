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
 * routes against this root not-found, not the route group's. A signed-in
 * visitor gets the app's frame with the app 404 (Q-8), never the marketing
 * 404: the (app) layout is the one place the shell's data is already
 * assembled, so it renders around the group's screen. Signed out, the
 * site's screen renders as before.
 */
export default async function NotFound() {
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
