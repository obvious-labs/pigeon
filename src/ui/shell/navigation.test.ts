import { describe, expect, test } from 'vitest';

import { amiStatusDetail, liveView, type ShellSidebarCounts } from './navigation';

/** A workspace with no data at all: every count is the workspace's own zero. */
const FRESH: ShellSidebarCounts = {
  inboxOpen: 0,
  holes: [],
  flocksInAir: 0,
  amiDrafts: 0,
  connectorsConnected: 0,
  connectorsTotal: 0,
  amiAnsweredToday: 0,
  amiPaused: false,
};

/** The Bird Seed demo workspace's numbers (W-12), reached only with data. */
const DEMO: ShellSidebarCounts = {
  inboxOpen: 61,
  holes: [],
  flocksInAir: 3,
  amiDrafts: 6,
  connectorsConnected: 6,
  connectorsTotal: 6,
  amiAnsweredToday: 38,
  amiPaused: false,
};

describe('liveView (W-63)', () => {
  test('a fresh workspace reads its own zeros, never the demo numbers', () => {
    expect(liveView('Flocks', FRESH)).toEqual({ count: '0' });
    expect(liveView('Ami', FRESH)).toEqual({ count: '0 drafts' });
    expect(liveView('Connectors', FRESH)).toEqual({ count: '0 of 0' });
  });

  test('the demo workspace keeps the prototype numbers (W-12)', () => {
    expect(liveView('Inbox', DEMO)).toEqual({ count: '61' });
    expect(liveView('Flocks', DEMO)).toEqual({ count: '3' });
    expect(liveView('Ami', DEMO)).toEqual({ count: '6 drafts' });
    expect(liveView('Connectors', DEMO)).toEqual({ count: '6 of 6' });
  });

  test('one draft reads the singular', () => {
    const one = { ...FRESH, amiDrafts: 1 };
    expect(liveView('Ami', one)).toEqual({ count: '1 draft' });
  });

  test('an unknown view keeps the static words', () => {
    expect(liveView('Feedback', DEMO)).toBeNull();
  });
});

describe('amiStatusDetail (W-63)', () => {
  test('a fresh workspace reads its own zeros', () => {
    expect(amiStatusDetail(FRESH)).toBe('0 answered alone today. 0 drafts wait for you.');
  });

  test('the demo numbers survive when the data backs them', () => {
    expect(amiStatusDetail(DEMO)).toBe('38 answered alone today. 6 drafts wait for you.');
  });

  test('one draft waits, singular', () => {
    expect(amiStatusDetail({ ...FRESH, amiDrafts: 1, amiAnsweredToday: 1 })).toBe(
      '1 answered alone today. 1 draft waits for you.',
    );
  });
});
