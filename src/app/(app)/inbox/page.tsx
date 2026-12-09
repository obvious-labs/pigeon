import { redirect } from 'next/navigation';

/**
 * /inbox — the bare hole URL. Every inbox screen lives at /inbox/<hole>
 * (/inbox/all is the app's canonical list URL: the sidebar, the proxy guard
 * and every internal link point there), so a bare /inbox request forwards to
 * it rather than 404ing (S-8). Signed-out visitors never reach this page —
 * the proxy guard redirects them to /sign-in first.
 */
export default function InboxIndexPage() {
  redirect('/inbox/all');
}
