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
    expect(liveView('Flocks', FRESH)).toEqual({
      label: 'Flocks, 0 in the air',
      count: '0',
    });
    expect(liveView('Ami', FRESH)).toEqual({ label: 'Ami, 0 drafts', count: '0 drafts' });
    expect(liveView('Connectors', FRESH)).toEqual({
      label: 'Connectors, 0 of 0 connected',
      count: '0 of 0',
    });
  });

  test('the demo workspace keeps the prototype words (W-12)', () => {
    expect(liveView('Inbox', DEMO)).toEqual({ label: 'Inbox, 61 open', count: '61' });
    expect(liveView('Flocks', DEMO)).toEqual({ label: 'Flocks, 3 in the air', count: '3' });
    expect(liveView('Ami', DEMO)).toEqual({ label: 'Ami, 6 drafts', count: '6 drafts' });
    expect(liveView('Connectors', DEMO)).toEqual({
      label: 'Connectors, 6 of 6 connected',
      count: '6 of 6',
    });
  });

  test('one draft reads the singular', () => {
    const one = { ...FRESH, amiDrafts: 1 };
    expect(liveView('Ami', one)).toEqual({ label: 'Ami, 1 draft', count: '1 draft' });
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
