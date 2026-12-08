/**
 * Whether the visitor has a session. P-3: signed in, the website header (and
 * every account action) offer "Open Pigeon" instead of the sign-in actions.
 *
 * Better Auth is not wired yet (the sign-in package owns it, decision 0003);
 * until its session helpers land this reports signed out, which keeps the
 * signed-out states exactly as the prototype draws them. The signed-in
 * variants are already built behind this switch, so wiring it later is a
 * one-line change per page, not a redesign.
 */
export function isSignedIn(): boolean {
  return false;
}
