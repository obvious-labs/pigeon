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
