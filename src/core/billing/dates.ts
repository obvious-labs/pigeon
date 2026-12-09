/**
 * The billing calendar: the dates a subscription runs to. All calendar
 * work is explicit UTC (the repo rule, core/shared/dates); a subscription
 * month is a calendar month, never a 30 × 24h ms count — the raw ms form
 * this arithmetic replaced drifts past short months and contradicted the
 * "in a month" wording the screens show.
 */

/**
 * One subscription month after `from`, on the UTC calendar: the same
 * day-of-month next month at `from`'s UTC time of day, clamped to the
 * target month's length (a Jan 31 period runs to Feb 28, or Feb 29 in a
 * leap year).
 */
export function nextMonthlyPeriodEnd(from: Date): Date {
  // Day 0 of the month after the target month is the target month's last
  // day — the clamp for a day-of-month the target month does not have.
  const daysInTargetMonth = new Date(
    Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 2, 0),
  ).getUTCDate();
  return new Date(
    Date.UTC(
      from.getUTCFullYear(),
      from.getUTCMonth() + 1,
      Math.min(from.getUTCDate(), daysInTargetMonth),
      from.getUTCHours(),
      from.getUTCMinutes(),
      from.getUTCSeconds(),
      from.getUTCMilliseconds(),
    ),
  );
}
