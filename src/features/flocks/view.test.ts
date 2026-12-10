import { describe, expect, it } from 'vitest';

import {
  arrivalCounts,
  arrivalDayLabels,
  flockUpdateLine,
  issueChipForPullRequest,
  issueProgressStepsFromDates,
  linkFormDefaultRepo,
  memberVia,
  pullRequestMeta,
  sinceChipWord,
} from './view';

/**
 * The UTC rule (core/conversations/format.ts, core/shared/dates.ts): calendar
 * work elsewhere is explicit UTC. U-16 carves out the Flocks day labels:
 * they resolve in the workspace's zone, so a label never names a day that
 * has not happened where the person is. These tests pin instants whose UTC
 * calendar day differs from the America/New_York day — the evening-in-America
 * case (UTC already Thursday, Eastern still Wednesday).
 */

// A UTC Monday 02:00 that is Sunday 21:00 in New York.
const MONDAY_0200Z = new Date('2026-12-07T02:00:00Z');
// A UTC Nov 23 00:30 that is Nov 22 19:30 in New York.
const NOV23_0030Z = new Date('2026-11-23T00:30:00Z');
const TUESDAY_NOONZ = new Date('2026-12-08T12:00:00Z');

describe('sinceChipWord', () => {
  // U-16: the flock card's "Started" chip resolves in the workspace's
  // zone, not UTC. This instant is UTC Thursday 02:00 but Wednesday
  // 21:00 in New York — the evening-in-America case: a UTC calculation
  // names Thursday, a day that has not happened yet there.
  const THURSDAY_0200Z = new Date('2026-12-03T02:00:00Z');
  // Saturday 21:00 New York on Nov 28, so the chip falls in the weekday range.
  const SUNDAY_0200Z = new Date('2026-11-29T02:00:00Z');

  it('names the workspace-zone weekday, not the UTC weekday', () => {
    expect(sinceChipWord(SUNDAY_0200Z, THURSDAY_0200Z, 'America/New_York')).toBe('Saturday');
  });

  it('never names a day that has not happened in the workspace zone', () => {
    // Created "now", late Wednesday Eastern: the label must read Wednesday.
    expect(sinceChipWord(THURSDAY_0200Z, THURSDAY_0200Z, 'America/New_York')).toBe('Wednesday');
  });

  it('reads yesterday from the workspace-zone calendar', () => {
    const now = new Date('2026-12-03T02:00:00Z');
    const aDayBefore = new Date('2026-12-02T02:00:00Z'); // Tuesday 21:00 New York.
    expect(sinceChipWord(aDayBefore, now, 'America/New_York')).toBe('yesterday');
  });

  it('still pins an explicit UTC call to the UTC weekday', () => {
    expect(sinceChipWord(SUNDAY_0200Z, THURSDAY_0200Z, 'UTC')).toBe('Sunday');
  });

  it('formats the workspace-zone month-day for older dates', () => {
    // Nov 23 00:30Z is Nov 22 in New York.
    expect(sinceChipWord(NOV23_0030Z, TUESDAY_NOONZ, 'America/New_York')).toBe('Nov 22');
  });
});

describe('memberVia', () => {
  it('reads the day from UTC, not the server zone', () => {
    expect(memberVia('gmail', MONDAY_0200Z, TUESDAY_NOONZ)).toBe('Gmail, Mon');
  });
});

describe('arrivalCounts', () => {
  it('buckets by the UTC calendar day', () => {
    // 02:00Z on Dec 8 is Dec 7 in New York: the local-time copy counts it
    // on the previous bar.
    expect(arrivalCounts([new Date('2026-12-08T02:00:00Z')], TUESDAY_NOONZ)).toEqual([0, 0, 0, 1]);
  });
});

describe('arrivalDayLabels', () => {
  it('labels today in the workspace zone, not UTC (U-16 evening-in-America)', () => {
    // 02:00Z Thursday Dec 3 is 21:00 Wednesday Dec 2 in New York.
    const now = new Date('2026-12-03T02:00:00Z');
    const labels = arrivalDayLabels(now, 'America/New_York');
    expect(labels.map((label) => label.short)).toEqual(['Sun', 'Mon', 'Tue', 'Wed']);
    expect(labels[3]).toMatchObject({ short: 'Wed', full: 'Wednesday', today: true });
  });

  it('marks only the last bar as today, in full-name aria form', () => {
    const now = new Date('2026-12-08T12:00:00Z'); // Tuesday noon UTC.
    const labels = arrivalDayLabels(now, 'UTC');
    expect(labels.map((label) => `${label.full}${label.today ? ', so far' : ''}`)).toEqual([
      'Saturday',
      'Sunday',
      'Monday',
      'Tuesday, so far',
    ]);
  });
});

describe('flockUpdateLine', () => {
  it('names the UTC weekday for a sent update', () => {
    expect(
      flockUpdateLine({
        body: 'Shipped the fix.',
        sentByName: 'Wren',
        toldCount: 5,
        createdAt: MONDAY_0200Z,
        now: TUESDAY_NOONZ,
      }),
    ).toBe('“Shipped the fix.” Sent to all on Monday.');
  });

  it('never claims a send when nothing went out (woc_er7 defect 2)', () => {
    const line = flockUpdateLine({
      body: 'Shipped the fix.',
      sentByName: 'Wren',
      toldCount: 0,
      createdAt: MONDAY_0200Z,
      now: TUESDAY_NOONZ,
    });
    expect(line).toBe(
      '“Shipped the fix.” The update did not go out. No one was told. Try writing it again.',
    );
    expect(line).not.toContain('Sent');
    expect(line).not.toContain('just now');
  });
});

describe('the linked-issue card with a pull request (W-56b, D-4)', () => {
  it('the chip reads Merged in the shipped tone when the PR has merged', () => {
    expect(issueChipForPullRequest({ state: 'merged' }, 'in_review')).toEqual({
      label: 'Merged',
      tone: 'green',
    });
  });

  it('the chip keeps the stored status when the PR is open or absent', () => {
    expect(issueChipForPullRequest({ state: 'open' }, 'in_review')).toEqual({
      label: 'Fix in review',
      tone: 'solid',
    });
    expect(issueChipForPullRequest(null, 'shipped')).toEqual({
      label: 'Shipped',
      tone: 'green',
    });
  });

  it('the trailing step becomes Merged and carries the PR number when merged', () => {
    const steps = issueProgressStepsFromDates(
      'in_review',
      { reported: MONDAY_0200Z, linked: MONDAY_0200Z },
      TUESDAY_NOONZ,
      { number: 219, state: 'merged' },
    );
    expect(steps.at(-1)).toMatchObject({
      title: 'Merged',
      detail: 'Pull request #219 merged.',
      state: 'done',
    });
  });

  it('the trailing step stays Shipped when the PR is open or absent', () => {
    const steps = issueProgressStepsFromDates(
      'in_review',
      { reported: MONDAY_0200Z, linked: MONDAY_0200Z },
      TUESDAY_NOONZ,
      { number: 219, state: 'open' },
    );
    expect(steps.at(-1)).toMatchObject({ title: 'Shipped', detail: 'Not yet.' });
    const noPr = issueProgressStepsFromDates(
      'in_review',
      {
        reported: MONDAY_0200Z,
        linked: MONDAY_0200Z,
      },
      TUESDAY_NOONZ,
    );
    expect(noPr.at(-1)).toMatchObject({ title: 'Shipped' });
  });

  it('the trailing step never reads Not yet once the fix has shipped (drift D1)', () => {
    // Drift D1 (art_yMAg2b8E): with the stored status shipped and no live
    // merged-PR read, the trailing step still read "Not yet." — a
    // contradiction with the shipped state the same page shows. D-4: once
    // shipped, the trailing step composes the shipped state honestly.
    const noPr = issueProgressStepsFromDates(
      'shipped',
      { reported: MONDAY_0200Z, linked: MONDAY_0200Z },
      TUESDAY_NOONZ,
      null,
    );
    expect(noPr.at(-1)).toMatchObject({ title: 'Shipped', state: 'done' });
    expect(noPr.at(-1)?.detail).not.toContain('Not yet');

    // The same honesty holds when the live read finds the PR still open.
    const openPr = issueProgressStepsFromDates(
      'shipped',
      { reported: MONDAY_0200Z, linked: MONDAY_0200Z },
      TUESDAY_NOONZ,
      { number: 219, state: 'open' },
    );
    expect(openPr.at(-1)).toMatchObject({ title: 'Shipped', state: 'done' });
    expect(openPr.at(-1)?.detail).not.toContain('Not yet');
  });

  it('the meta line words the PR state and hands back a real link', () => {
    expect(
      pullRequestMeta({
        number: 219,
        state: 'open',
        url: 'https://github.com/birdseed/app/pull/219',
      }),
    ).toEqual({
      words: 'Pull request #219 is open on the fix.',
      linkLabel: 'View it on GitHub.',
      url: 'https://github.com/birdseed/app/pull/219',
    });
    expect(
      pullRequestMeta({
        number: 219,
        state: 'closed',
        url: 'https://github.com/birdseed/app/pull/219',
      }).words,
    ).toBe('Pull request #219 was closed without merging.');
  });
});

/**
 * GH-1 (todo_OYwI6hF9): the link form must not default to a repository
 * that is not actually connected and readable. An existing linked repo
 * stays selected; only where the emulated double serves reads does the
 * field open on birdseed/app; a deployed workspace opens empty and the
 * form's hint carries the honest guidance.
 */
describe('linkFormDefaultRepo (GH-1)', () => {
  it('keeps an existing linked repository selected everywhere', () => {
    expect(linkFormDefaultRepo('imanipigeon/pigeon-empty-test', false)).toBe(
      'imanipigeon/pigeon-empty-test',
    );
    expect(linkFormDefaultRepo('birdseed/app', true)).toBe('birdseed/app');
  });

  it('defaults to the emulated double fixture only in emulated mode', () => {
    expect(linkFormDefaultRepo(null, true)).toBe('birdseed/app');
  });

  it('leaves the field empty in a deployed workspace without a linked repo', () => {
    // The form renders its "A repository the workspace's GitHub connection
    // can read." hint and an owner/repo placeholder for the empty default.
    expect(linkFormDefaultRepo(null, false)).toBe('');
  });
});
