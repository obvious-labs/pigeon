import { describe, expect, test } from 'vitest';

import {
  AMI_READY_DETAIL,
  AMI_READY_TITLE,
  amiStatusDetail,
  holeCountWords,
  liveView,
  type ShellSidebarCounts,
} from './navigation';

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

/** Day one (woc_empty1, woc_empty2): no conversation has ever existed. */
const FIRST_DAY: ShellSidebarCounts = {
  inboxOpen: 0,
  holes: [
    { id: 'h1', name: 'Kind words', slug: 'kind-words', open: 0, amiMayDraft: true },
    { id: 'h2', name: 'Shooed', slug: 'shooed', open: 1, amiMayDraft: false },
  ],
  flocksInAir: 0,
  amiDrafts: 0,
  connectorsConnected: 1,
  connectorsTotal: 6,
  amiAnsweredToday: 0,
  amiPaused: false,
  firstDay: true,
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

describe('day one sidebar words (woc_empty1, woc_empty2)', () => {
  test('the Ami status reads Ami is ready with the on-duty detail', () => {
    expect(AMI_READY_TITLE).toBe('Ami is ready');
    expect(AMI_READY_DETAIL).toBe('On duty now. When the first message lands, Ami sorts it.');
  });

  test('an empty hole reads No mail yet, never a bare zero', () => {
    expect(holeCountWords(0, true)).toBe('No mail yet');
    expect(holeCountWords(0, false)).toBe('No mail yet');
    expect(holeCountWords(0, undefined)).toBe('No mail yet');
  });

  test('on day one a hole with its first mail reads N new', () => {
    expect(holeCountWords(1, true)).toBe('1 new');
    expect(holeCountWords(3, true)).toBe('3 new');
  });

  test('after day one a hole with open mail reads the plain number', () => {
    expect(holeCountWords(1, false)).toBe('1');
    expect(holeCountWords(12, undefined)).toBe('12');
  });

  test('the first-day fixture keeps the demo numbers out of the sidebar', () => {
    expect(amiStatusDetail(FIRST_DAY)).not.toContain('38');
    expect(FIRST_DAY.holes.map((hole) => holeCountWords(hole.open, FIRST_DAY.firstDay))).toEqual([
      'No mail yet',
      '1 new',
    ]);
  });
});
