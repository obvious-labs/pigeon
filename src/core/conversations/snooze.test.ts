/** Unit tests for the snooze choices and the filter pills (W-14, W-17). */
import { describe, expect, it } from 'vitest';

import { parseFilter, FILTERS } from './filters';
import { snoozeChoice, snoozeOptions } from './snooze';

describe('snoozeOptions', () => {
  it('offers the prototype three choices in order', () => {
    const options = snoozeOptions(new Date('2026-12-08T10:00:00Z'));
    expect(options.map((option) => option.label)).toEqual([
      'Later today',
      'Tomorrow morning',
      'Next Monday',
    ]);
  });

  it('snoozes later today to 5 PM', () => {
    const options = snoozeOptions(new Date('2026-12-08T10:00:00Z'));
    expect(options[0]?.until.toISOString()).toBe('2026-12-08T17:00:00.000Z');
  });

  it('snoozes later today three hours out when 5 PM has passed', () => {
    const now = new Date('2026-12-08T18:00:00Z');
    const options = snoozeOptions(now);
    expect(options[0]?.until.toISOString()).toBe('2026-12-08T21:00:00.000Z');
  });

  it('snoozes tomorrow morning to 9 AM', () => {
    const options = snoozeOptions(new Date('2026-12-08T10:00:00Z'));
    expect(options[1]?.until.toISOString()).toBe('2026-12-09T09:00:00.000Z');
  });

  it('snoozes next Monday to the coming Monday, a week out when today is one', () => {
    const tuesday = snoozeOptions(new Date('2026-12-08T10:00:00Z'));
    expect(tuesday[2]?.until.toISOString()).toBe('2026-12-14T09:00:00.000Z');
    const monday = snoozeOptions(new Date('2026-12-14T10:00:00Z'));
    expect(monday[2]?.until.toISOString()).toBe('2026-12-21T09:00:00.000Z');
  });

  it('finds one choice by key and nothing for an unknown key', () => {
    const now = new Date('2026-12-08T10:00:00Z');
    expect(snoozeChoice('tomorrow_morning', now)?.label).toBe('Tomorrow morning');
    expect(snoozeChoice('next_year', now)).toBeUndefined();
  });

  // CK-5: "Later today" means the workspace's local today. Eastern reads
  // 5:00 PM in New York — which in winter is a different UTC hour than the
  // default zone's.
  it('lands later today at 5 PM in the viewer zone (Eastern)', () => {
    const now = new Date('2026-12-08T20:00:00Z'); // 3:00 PM EST
    const options = snoozeOptions(now, 'America/New_York');
    expect(options[0]?.until.toISOString()).toBe('2026-12-08T22:00:00.000Z');
    expect(options[1]?.until.toISOString()).toBe('2026-12-09T14:00:00.000Z');
    expect(options[2]?.until.toISOString()).toBe('2026-12-14T14:00:00.000Z');
  });

  it('reads the local calendar across the summer offset (DST)', () => {
    const now = new Date('2026-07-08T20:00:00Z'); // 4:00 PM EDT
    const options = snoozeOptions(now, 'America/New_York');
    expect(options[0]?.until.toISOString()).toBe('2026-07-08T21:00:00.000Z'); // 5 PM EDT
    expect(options[1]?.until.toISOString()).toBe('2026-07-09T13:00:00.000Z'); // 9 AM EDT
  });

  it('keeps later today honest when the local date is a day ahead of UTC', () => {
    const now = new Date('2026-12-08T23:00:00Z'); // 8:00 AM Dec 9 in Tokyo
    const options = snoozeOptions(now, 'Asia/Tokyo');
    expect(options[0]?.until.toISOString()).toBe('2026-12-09T08:00:00.000Z'); // 5 PM JST Dec 9
    expect(options[1]?.until.toISOString()).toBe('2026-12-10T00:00:00.000Z'); // 9 AM JST Dec 10
  });
});

describe('FILTERS', () => {
  it('carries the prototype pills in their order', () => {
    expect(FILTERS.map((filter) => filter.label)).toEqual([
      'All',
      'Needs you',
      'Ami handled',
      'Snoozed',
      'Done',
    ]);
  });

  it('parses the URL value and falls back to All', () => {
    expect(parseFilter('needs_you')).toBe('needs_you');
    expect(parseFilter('sneaky')).toBe('all');
    expect(parseFilter(undefined)).toBe('all');
  });

  // CK-13: the address style for query params is hyphens (matching the
  // pigeonhole decision), but links and bookmarks carrying the old
  // underscore spellings must still reach the right queue.
  it('accepts the old underscore filter spellings (CK-13)', () => {
    expect(parseFilter('needs-you')).toBe('needs_you');
    expect(parseFilter('ami-handled')).toBe('ami_handled');
    expect(parseFilter('needs_you')).toBe('needs_you');
    expect(parseFilter('ami_handled')).toBe('ami_handled');
  });

  it('carries the hyphenated URL spelling on the pill hrefs (CK-13)', () => {
    expect(FILTERS.map((filter) => filter.urlKey)).toEqual([
      'all',
      'needs-you',
      'ami-handled',
      'snoozed',
      'done',
    ]);
  });
});
