/**
 * Layer-neutral UTC calendar primitives. All calendar work is explicit UTC —
 * the demo workspace's times are UTC and determinism beats a viewer's zone
 * for v1's fake clock. The display formatters build on these comparisons.
 */

/** UTC calendar date, as y-m-d, for same-day comparisons. */
export function utcDateKey(at: Date): string {
  return at.toISOString().slice(0, 10);
}

/** The same instant shifted `days` on the UTC calendar; the input is untouched. */
export function shiftUtcDays(at: Date, days: number): Date {
  const shifted = new Date(at);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted;
}

/** Whether two instants fall on the same UTC calendar date. */
export function sameUtcDay(a: Date, b: Date): boolean {
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

/** Midnight UTC on the 1st of the month `at` falls in — the billing month's start. */
export function startOfUtcMonth(at: Date): Date {
  return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), 1));
}

/**
 * Zone-aware day labels for the Flocks screens (U-16). Unlike the UTC
 * primitives above, these resolve a date's weekday in an explicit
 * IANA zone — the workspace's zone (the server runtime's on
 * self-hosted deployments), so a label never names a day that has not
 * happened where the person is. Formatting follows the repo's `en-US`
 * Intl pattern (core/conversations/format.ts), parameterized by zone.
 */

/** The host runtime's IANA zone — the fallback "workspace" zone. */
export function runtimeTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** Weekday long name ('Monday') for the calendar day `at` falls on in `timeZone`. */
export function zoneDayName(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone }).format(at);
}

/** Weekday short name ('Mon') for the calendar day `at` falls on in `timeZone`. */
export function zoneDayShort(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone }).format(at);
}

/** Whole calendar days from `at`'s zone day to `now`'s zone day (0 = same day). */
export function zoneDaysBetween(at: Date, now: Date, timeZone: string): number {
  // en-CA gives a sortable YYYY-MM-DD, which parses as a UTC midnight.
  const day = (d: Date): number =>
    Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone }).format(d)) / 86_400_000;
  return Math.floor(day(now) - day(at));
}
