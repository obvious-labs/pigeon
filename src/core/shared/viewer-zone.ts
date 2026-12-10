/**
 * The display zone the workspace's times render in. The request's viewer
 * timezone (Vercel's `x-vercel-ip-timezone`, the region the signed-in
 * person's browser connects from) is the one source of "the workspace's
 * local time" a shared inbox has until a workspace-level setting exists;
 * anything unrecognizable — a missing header on localhost, a proxy's odd
 * value — falls back to the demo workspace's UTC, so the deterministic
 * fake-clock behavior the seed and tests rely on is the floor, never a
 * surprise.
 *
 * Deployed-runtime caveat (todo_A5kNVApy): Vercel derives the header from
 * the client IP's geo lookup, not the browser's Intl zone — a datacenter
 * or VPN egress geolocates to the wrong region or gets no header at all.
 * The Ami screen's client leaves therefore adopt the browser's own zone
 * after mount (features/ami/viewer-zone.ts), starting from this header's
 * zone so hydration matches the server render.
 */

/** Whether `candidate` names a zone Intl can render (rejects junk headers). */
export function isKnownTimeZone(candidate: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate });
    return true;
  } catch {
    return false;
  }
}

/** The header value's zone, else 'UTC'. Pure so pages pass `headers()`' read in. */
export function viewerTimeZoneFromHeader(value: string | null | undefined): string {
  if (value !== null && value !== undefined && isKnownTimeZone(value)) {
    return value;
  }
  return 'UTC';
}
