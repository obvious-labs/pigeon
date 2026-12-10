/**
 * The app route group's 404 (Q-8, reworded by S-4): an app address that does
 * not exist lands here, wrapped in the (app) layout, and draws the same
 * NotFound screen as the signed-out site — the site 404's words and spacing,
 * inside the shell's PageShell, so the 404 looks the same signed in and out.
 */
import { PageShell } from '@/ui/shell/PageShell';

import { NotFoundContent } from '../(site)/_components/NotFoundScreen';

export default function AppNotFound() {
  return (
    <PageShell>
      <NotFoundContent />
    </PageShell>
  );
}
