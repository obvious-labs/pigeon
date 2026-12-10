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

/**
 * Calendar parts of an instant as they fall in a named IANA zone — the
 * display-zone counterparts of the UTC primitives above. The snooze words
 * and targets read these, so "Later today" means the workspace's local
 * today, not UTC's. The default zone everywhere is 'UTC', which keeps the
 * demo workspace's deterministic fake-clock behavior exactly as it was.
 */
export interface ZonedParts {
  year: number;
  /** 1-12. */
  month: number;
  day: number;
  hour: number;
  minute: number;
  /** 0 (Sunday) through 6 (Saturday), as getUTCDay numbers them. */
  weekday: number;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function zonedFormatter(timeZone: string): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hourCycle: 'h23',
  });
}

/** The calendar parts of `at` as they fall in `timeZone`. */
export function zonedParts(at: Date, timeZone: string): ZonedParts {
  const parts: Record<string, string> = {};
  for (const part of zonedFormatter(timeZone).formatToParts(at)) {
    if (part.type !== 'literal') {
      parts[part.type] = part.value;
    }
  }
  const weekday = WEEKDAYS.indexOf(parts.weekday ?? '');
  if (weekday < 0 || parts.year === undefined || parts.month === undefined) {
    throw new Error(`unknown time zone "${timeZone}"`);
  }
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    weekday,
  };
}

/** A calendar date key ('y-m-d') as `at` falls in `timeZone`. */
export function zonedDateKey(at: Date, timeZone: string): string {
  const parts = zonedParts(at, timeZone);
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
}

/**
 * The instant of a wall-clock time (year, month 1-12, day, hour, minute)
 * in `timeZone`. Out-of-range fields normalize like Date.UTC (day 32 rolls
 * into the next month), so callers add days by adding to `day`. A second
 * pass resolves the offset across a DST edge: the first guess reads the
 * zone's offset at the wrong instant, the second reads it at the corrected
 * one, which lands within an hour of the wall clock on every side.
 */
export function zonedTime(
  parts: { year: number; month: number; day: number; hour: number; minute: number },
  timeZone: string,
): Date {
  const naive = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  const offsetAt = (at: Date): number => {
    const observed = zonedParts(at, timeZone);
    const observedNaive = Date.UTC(
      observed.year,
      observed.month - 1,
      observed.day,
      observed.hour,
      observed.minute,
    );
    return observedNaive - at.getTime();
  };
  let timestamp = naive - offsetAt(new Date(naive));
  timestamp = naive - offsetAt(new Date(timestamp));
  return new Date(timestamp);
}
