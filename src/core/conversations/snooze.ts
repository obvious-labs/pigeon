/**
 * The Snooze menu's three choices (W-17), as the prototype draws them:
 * Later today, Tomorrow morning, Next Monday. Pure date math so the
 * server action computes the same times the unit tests prove. The wall
 * clock the choices mean is `timeZone`'s (the workspace's local zone);
 * the default 'UTC' keeps the demo workspace's fake clock deterministic.
 */

import { zonedParts, zonedTime } from '@/core/shared/dates';

/** The Snooze menu's choice key. @public — the controller pages carry it through the URL. */
export type SnoozeChoiceKey = 'later_today' | 'tomorrow_morning' | 'next_monday';

export interface SnoozeChoice {
  key: SnoozeChoiceKey;
  label: string;
  until: Date;
}

/**
 * Later today is 5:00 PM local, or three hours from now when that has
 * already passed; Tomorrow morning and Next Monday are 9:00 AM local.
 * Next Monday is the coming Monday, a week out when today is one.
 */
export function snoozeOptions(now: Date, timeZone = 'UTC'): SnoozeChoice[] {
  const parts = zonedParts(now, timeZone);
  const laterToday = zonedTime({ ...parts, hour: 17, minute: 0 }, timeZone);
  const evening = new Date(now.getTime() + 3 * 60 * 60 * 1000);
  const daysUntilMonday = (1 - parts.weekday + 7) % 7;
  return [
    {
      key: 'later_today',
      label: 'Later today',
      until: laterToday.getTime() > now.getTime() ? laterToday : evening,
    },
    {
      key: 'tomorrow_morning',
      label: 'Tomorrow morning',
      until: zonedTime({ ...parts, day: parts.day + 1, hour: 9, minute: 0 }, timeZone),
    },
    {
      key: 'next_monday',
      label: 'Next Monday',
      until: zonedTime(
        { ...parts, day: parts.day + (daysUntilMonday || 7), hour: 9, minute: 0 },
        timeZone,
      ),
    },
  ];
}

export function snoozeChoice(key: string, now: Date, timeZone = 'UTC'): SnoozeChoice | undefined {
  return snoozeOptions(now, timeZone).find((choice) => choice.key === key);
}
