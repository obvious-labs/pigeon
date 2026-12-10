/**
 * Display formatting for the inbox screens (W-15, W-16, W-17). Pure
 * functions, unit tested; the pages call them server-side and pass the
 * finished strings down, so the server and the client never disagree about
 * a time. All calendar work is explicit UTC: the demo workspace's times
 * are UTC and determinism beats a viewer's zone for v1's fake clock.
 */
import { shiftUtcDays, utcDateKey, zonedDateKey, zonedParts, zonedTime } from '@/core/shared/dates';
import { DAY_MS } from '@/core/shared/time';
import { firstNameOf } from '@/core/shared/names';
import { isRawSlackUserId } from './slack-intake';
const TIME = 'en-US';

function formatter(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat(TIME, { ...options, timeZone: 'UTC' });
}

const clock = formatter({ hour: 'numeric', minute: '2-digit', hour12: true });
const monthDay = formatter({ month: 'short', day: 'numeric' });
const monthDayYear = formatter({ month: 'short', day: 'numeric', year: 'numeric' });
const monthYear = formatter({ month: 'short', year: 'numeric' });

/** A row's time (W-15): a clock time today, "Yesterday", else a date. */
export function formatRowTime(at: Date, now: Date): string {
  const key = utcDateKey(at);
  if (key === utcDateKey(now)) {
    return clock.format(at);
  }
  if (key === utcDateKey(shiftUtcDays(now, -1))) {
    return 'Yesterday';
  }
  if (at.getUTCFullYear() === now.getUTCFullYear()) {
    return monthDay.format(at);
  }
  return monthDayYear.format(at);
}

/** A message's time in the thread (W-16): "10:36 AM". */
export function formatMessageTime(at: Date): string {
  return clock.format(at);
}

/** The customer-facts date (W-16): "Mar 2025". */
export function formatCustomerSince(at: Date): string {
  return monthYear.format(at);
}

/** A short month-day, as the details panel words it: "Oct 12". */
export function formatMonthDay(at: Date): string {
  return monthDay.format(at);
}

/**
 * A snooze's end in words (W-17): "today, 5:00 PM", "tomorrow, 9:00 AM",
 * the weekday inside a week ("Monday, 9:00 AM"), else the date. The words
 * answer to `timeZone`'s calendar (the workspace's local zone) — a 5:23 PM
 * Eastern snooze that lands at 1:23 AM UTC is "today, 8:23 PM", never
 * "tomorrow". The default 'UTC' keeps the demo's fake clock deterministic.
 */
export function formatSnoozedUntil(until: Date, now: Date, timeZone = 'UTC'): string {
  const clock = new Intl.DateTimeFormat(TIME, {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone,
  });
  const weekday = new Intl.DateTimeFormat(TIME, { weekday: 'long', timeZone });
  const monthDayYear = new Intl.DateTimeFormat(TIME, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone,
  });
  const time = clock.format(until);
  const key = zonedDateKey(until, timeZone);
  if (key === zonedDateKey(now, timeZone)) {
    return `today, ${time}`;
  }
  // Tomorrow's key comes from the zone's own calendar (noon, off the DST
  // edge), not now + 24h, which a spring-forward hour can misdate.
  const nowParts = zonedParts(now, timeZone);
  const tomorrow = zonedTime({ ...nowParts, day: nowParts.day + 1, hour: 12, minute: 0 }, timeZone);
  if (key === zonedDateKey(tomorrow, timeZone)) {
    return `tomorrow, ${time}`;
  }
  if (until.getTime() - now.getTime() < 7 * DAY_MS) {
    return `${weekday.format(until)}, ${time}`;
  }
  return monthDayYear.format(until);
}

/**
 * A customer's name for the screen. A legacy row that only stored a raw
 * Slack user id (before intake persisted profile names) reads as a
 * graceful label instead of the bare id.
 */
export function displayCustomerName(name: string): string {
  return isRawSlackUserId(name) ? 'Slack user' : name;
}

/**
 * Who a reply addresses, as the composer's label words it (W-5). A person
 * gets their first name — "Your reply to Viktor". A chat visitor keeps
 * their whole synthetic name: "Chat visitor 1a2b3c4d" is not a first name,
 * and first-naming it produced the dishonest "Your reply to Chat".
 */
export function replyAddresseeOf(name: string): string {
  return name.startsWith('Chat visitor ') ? name : firstNameOf(name);
}

/**
 * A message's channel in the thread's "via ..." line (W-16): Gmail and
 * Slack are product names, the widget is "chat". An unknown value shows
 * as itself rather than being swallowed.
 */
export function channelLabel(channel: string): string {
  switch (channel) {
    case 'gmail':
      return 'Gmail';
    case 'slack':
      return 'Slack';
    case 'chat':
      return 'chat';
    default:
      return channel;
  }
}
