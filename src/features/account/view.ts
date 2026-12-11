/**
 * The sign-in and sessions screen's view shaping (issue #330, TZ-1 polish
 * from the #331 walk): pure functions so the tests pin the copy (Q-5) and
 * the screen stays presentational. The session rows' clocks read the
 * viewer's zone, the same rule the security log's rows follow: the server
 * page draws them in the request header's zone, and the client leaf
 * re-renders after mount in the browser's own zone.
 */

/** The row's start, formatted for reading: "2026-12-11 07:20 UTC" when the
 * zone is UTC; the same shape, suffixed with the zone it was drawn in,
 * otherwise. Pure in `timeZone`, which is required: a clock that silently
 * falls back to a runtime zone is the #302 defect class. */
export function sessionStartedAt(createdAt: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone,
  }).formatToParts(createdAt);
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((p) => p.type === type)?.value ?? '';
  // The formatter's hour for hour12: false can still draw "24" at
  // midnight on some runtimes; the log's clock never hits it (12-hour),
  // but a 24-hour field does, so normalize it the way en-CA would.
  const hour = part('hour') === '24' ? '00' : part('hour');
  return `${part('year')}-${part('month')}-${part('day')} ${hour}:${part('minute')} ${timeZone}`;
}
