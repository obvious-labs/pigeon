/**
 * When a feedback note was written, in the prototype's words (W-81):
 * "just now", "today at 9:40", "yesterday at 18:05", then "Dec 3".
 * Times render in UTC so the words match the demo seed and stay
 * deterministic in tests; the deployed server also runs UTC.
 */

const MINUTE_MS = 60_000;

function clockTime(date: Date): string {
  // The prototype draws "today at 9:40": hours unpadded, minutes padded.
  return `${date.getUTCHours()}:${String(date.getUTCMinutes()).padStart(2, '0')}`;
}

function sameUtcDay(a: Date, b: Date): boolean {
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

function utcDayShifted(date: Date, days: number): Date {
  const shifted = new Date(date);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted;
}

export function formatWhen(createdAt: Date, now: Date): string {
  const ageMs = now.getTime() - createdAt.getTime();
  if (ageMs >= 0 && ageMs < MINUTE_MS) {
    return 'just now';
  }
  if (sameUtcDay(createdAt, now)) {
    return `today at ${clockTime(createdAt)}`;
  }
  if (sameUtcDay(createdAt, utcDayShifted(now, -1))) {
    return `yesterday at ${clockTime(createdAt)}`;
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(createdAt);
}
