/** Unit tests for the pure display formatters (W-15, W-16, W-17). */
import { describe, expect, it } from 'vitest';

import {
  channelLabel,
  displayCustomerName,
  formatCustomerSince,
  formatMessageTime,
  formatRowTime,
  formatSnoozedUntil,
  replyAddresseeOf,
} from './format';

const NOW = new Date('2026-12-08T12:00:00Z');

describe('formatRowTime', () => {
  it('shows a clock time for today', () => {
    expect(formatRowTime(new Date('2026-12-08T10:36:00Z'), NOW)).toBe('10:36 AM');
  });

  it('shows Yesterday for the day before', () => {
    expect(formatRowTime(new Date('2026-12-07T23:10:00Z'), NOW)).toBe('Yesterday');
  });

  it('shows a short date for an older day this year', () => {
    expect(formatRowTime(new Date('2026-12-01T09:00:00Z'), NOW)).toBe('Dec 1');
  });

  it('shows the year for an older year', () => {
    expect(formatRowTime(new Date('2025-01-15T09:00:00Z'), NOW)).toBe('Jan 15, 2025');
  });
});

describe('formatMessageTime', () => {
  it('formats a thread message time', () => {
    expect(formatMessageTime(new Date('2026-12-08T10:38:00Z'))).toBe('10:38 AM');
  });

  it('pads to two digits past noon and midnight hours', () => {
    expect(formatMessageTime(new Date('2026-12-08T13:05:00Z'))).toBe('1:05 PM');
  });

  it('answers to the zone: 4:19 UTC is 11:19 PM Eastern (TZ-1, the retest case)', () => {
    expect(formatMessageTime(new Date('2026-12-10T04:19:00Z'), 'America/New_York')).toBe(
      '11:19 PM',
    );
  });
});

describe('formatRowTime in the workspace zone (TZ-1)', () => {
  // The retest moment: 2026-12-10 04:19 UTC = 11:19 PM Eastern (TZ-1).
  const NOW = new Date('2026-12-10T04:19:00Z');

  it('reads "Yesterday" by the zone calendar, not the UTC one', () => {
    // 2026-12-08 14:00 UTC is 9:00 AM Dec 8 in New York — zone-yesterday
    // (now is 11:19 PM ET Dec 9) — while the UTC default is two UTC days
    // behind and prints the date instead.
    expect(formatRowTime(new Date('2026-12-08T14:00:00Z'), NOW, 'America/New_York')).toBe(
      'Yesterday',
    );
    expect(formatRowTime(new Date('2026-12-08T14:00:00Z'), NOW)).toBe('Dec 8');
  });

  it('reads a same-zone-day clock, even across the UTC boundary', () => {
    expect(formatRowTime(new Date('2026-12-10T04:19:00Z'), NOW, 'America/New_York')).toBe(
      '11:19 PM',
    );
  });
});

describe('formatCustomerSince', () => {
  it('formats month and year', () => {
    expect(formatCustomerSince(new Date('2025-03-01T00:00:00Z'))).toBe('Mar 2025');
  });
});

describe('formatSnoozedUntil', () => {
  it('says today for a snooze ending the same day', () => {
    expect(formatSnoozedUntil(new Date('2026-12-08T17:00:00Z'), NOW)).toBe('today, 5:00 PM');
  });

  it('says tomorrow for a snooze ending the next morning', () => {
    expect(formatSnoozedUntil(new Date('2026-12-09T09:00:00Z'), NOW)).toBe('tomorrow, 9:00 AM');
  });

  it('says the weekday within a week', () => {
    expect(formatSnoozedUntil(new Date('2026-12-14T09:00:00Z'), NOW)).toBe('Monday, 9:00 AM');
  });

  it('says the date further out', () => {
    expect(formatSnoozedUntil(new Date('2027-01-04T09:00:00Z'), NOW)).toBe('Jan 4, 2027');
  });

  // CK-5: a 5:23 PM Eastern snooze (the +3h Later today) ends at 1:23 AM
  // UTC the next day — the words must follow New York, not the server zone.
  it('says today in the viewer zone when UTC has already rolled over', () => {
    const now = new Date('2026-12-08T22:23:00Z'); // 5:23 PM EST
    const until = new Date('2026-12-09T01:23:00Z'); // 8:23 PM EST, 1:23 AM UTC
    expect(formatSnoozedUntil(until, now, 'America/New_York')).toBe('today, 8:23 PM');
    // The default zone keeps the demo workspace's UTC behavior.
    expect(formatSnoozedUntil(until, now)).toBe('tomorrow, 1:23 AM');
  });

  it('words the clock in the viewer zone', () => {
    const now = new Date('2026-12-08T10:00:00Z');
    const until = new Date('2026-12-09T14:00:00Z'); // 9:00 AM EST
    expect(formatSnoozedUntil(until, now, 'America/New_York')).toBe('tomorrow, 9:00 AM');
  });
});

describe('displayCustomerName', () => {
  it('reads a legacy raw Slack user id as a label, not the id itself', () => {
    expect(displayCustomerName('U-nellabara')).toBe('Slack user');
    expect(displayCustomerName('U0123ABCD')).toBe('Slack user');
  });

  it('passes every real name through unchanged', () => {
    expect(displayCustomerName('Nell Abara')).toBe('Nell Abara');
    expect(displayCustomerName('Mail Customer')).toBe('Mail Customer');
  });
});

describe('replyAddresseeOf (W-5)', () => {
  it('gives a person their first name, as the composer label words it', () => {
    expect(replyAddresseeOf('Viktor Elmgren')).toBe('Viktor');
  });

  it('keeps the chat visitor\'s whole name — "Chat" is not a first name', () => {
    expect(replyAddresseeOf('Chat visitor 1a2b3c4d')).toBe('Chat visitor 1a2b3c4d');
  });
});

describe('channelLabel', () => {
  it('names the products and keeps chat as chat', () => {
    expect(channelLabel('gmail')).toBe('Gmail');
    expect(channelLabel('slack')).toBe('Slack');
    expect(channelLabel('chat')).toBe('chat');
  });

  it('shows an unknown channel as itself instead of hiding it', () => {
    expect(channelLabel('carrier_pigeon')).toBe('carrier_pigeon');
  });
});
