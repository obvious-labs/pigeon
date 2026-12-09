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
