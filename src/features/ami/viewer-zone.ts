/**
 * The Ami screen's client-side zone resolution (todo_A5kNVApy). The
 * request's `x-vercel-ip-timezone` is what the server renders with, but
 * Vercel derives it from the client IP's geo lookup — an Eastern browser
 * behind a datacenter or VPN egress gets the egress's zone, which is how
 * the deployed page read exactly UTC-8 in an Eastern browser. The
 * browser's own Intl zone is the person's actual zone, so the screen's
 * client leaves adopt it after mount.
 */
import { isKnownTimeZone } from '@/core/shared/viewer-zone';

/**
 * The browser's own IANA zone, or null when it names something Intl
 * cannot render (then the request header's zone stands).
 */
export function browserViewerZone(): string | null {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return isKnownTimeZone(zone) ? zone : null;
}
