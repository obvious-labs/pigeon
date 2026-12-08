/**
 * The Snooze menu's three choices (W-17), as the prototype draws them:
 * Later today, Tomorrow morning, Next Monday. Pure date math so the
 * server action computes the same times the unit tests prove.
 */

/** The Snooze menu's choice key. @public — the controller pages carry it through the URL. */
export type SnoozeChoiceKey = 'later_today' | 'tomorrow_morning' | 'next_monday';

export interface SnoozeChoice {
  key: SnoozeChoiceKey;
  label: string;
  until: Date;
}

function atHours(base: Date, daysAhead: number, hours: number, minutes = 0): Date {
  const at = new Date(base);
  at.setUTCDate(at.getUTCDate() + daysAhead);
  at.setUTCHours(hours, minutes, 0, 0);
  return at;
}

/**
 * Later today is 5:00 PM UTC, or three hours from now when that has
 * already passed; Tomorrow morning and Next Monday are 9:00 AM UTC.
 * Next Monday is the coming Monday, a week out when today is one.
 */
export function snoozeOptions(now: Date): SnoozeChoice[] {
  const laterToday = atHours(now, 0, 17);
  const evening = new Date(now.getTime() + 3 * 60 * 60 * 1000);
  const daysUntilMonday = (1 - now.getUTCDay() + 7) % 7;
  return [
    {
      key: 'later_today',
      label: 'Later today',
      until: laterToday.getTime() > now.getTime() ? laterToday : evening,
    },
    { key: 'tomorrow_morning', label: 'Tomorrow morning', until: atHours(now, 1, 9) },
    { key: 'next_monday', label: 'Next Monday', until: atHours(now, daysUntilMonday || 7, 9) },
  ];
}

export function snoozeChoice(key: string, now: Date): SnoozeChoice | undefined {
  return snoozeOptions(now).find((choice) => choice.key === key);
}
