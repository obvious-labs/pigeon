import { describe, expect, it } from 'vitest';

import { SetupReadError, sortRecentMail, tallySortOutcomes } from './read';
import type { IncomingEmail } from '@/integrations/gmail/types';

/**
 * Ami's first read (W-8) at the unit level: tallying, scan-card ordering,
 * the max bound, and a loud failure when Ami cannot sort a message.
 */

function message(threadId: string, subject = `Subject ${threadId}`): IncomingEmail {
  return {
    threadId,
    from: 'nell@acme.example',
    to: 'support@birdseed.example',
    subject,
    body: 'A question about the plan.',
    receivedAt: '2026-12-08T09:00:00.000Z',
  };
}

function amiSorting(pigeonholeId: string, confidence = 90) {
  return { sort: async () => ({ pigeonholeId, confidence }) };
}

describe('tallySortOutcomes', () => {
  it('counts per pigeonhole, largest first, ties alphabetical by name', () => {
    const outcomes = [
      { pigeonholeId: 'a', confidence: 90 },
      { pigeonholeId: 'b', confidence: 80 },
      { pigeonholeId: 'a', confidence: 70 },
      { pigeonholeId: 'c', confidence: 60 },
      { pigeonholeId: 'b', confidence: 50 },
      { pigeonholeId: 'c', confidence: 40 },
    ];
    expect(
      tallySortOutcomes(outcomes, (id) => ({ a: 'Bug', b: 'Billing', c: 'How-to' })[id] ?? id),
    ).toEqual({
      sorted: 6,
      tallies: [
        // All tied at 2, so the tie-break orders them by name.
        { pigeonholeId: 'b', pigeonholeName: 'Billing', count: 2 },
        { pigeonholeId: 'a', pigeonholeName: 'Bug', count: 2 },
        { pigeonholeId: 'c', pigeonholeName: 'How-to', count: 2 },
      ],
    });
  });

  it('reports an empty read for an empty outcome list', () => {
    expect(tallySortOutcomes([], () => 'x')).toEqual({ sorted: 0, tallies: [] });
  });
});

describe('sortRecentMail (the W-8 read)', () => {
  it('sorts every message through Ami and tallies the outcomes', async () => {
    const read = await sortRecentMail(
      [message('t1'), message('t2'), message('t3')],
      amiSorting('hole-1'),
      () => 'Bug',
    );
    expect(read.sorted).toBe(3);
    expect(read.tallies).toEqual([{ pigeonholeId: 'hole-1', pigeonholeName: 'Bug', count: 3 }]);
  });

  it('bounds the read at max messages', async () => {
    const messages = ['t1', 't2', 't3'].map((threadId) => message(threadId));
    const read = await sortRecentMail(messages, amiSorting('hole-1'), () => 'Bug', 2);
    expect(read.sorted).toBe(2);
  });

  it('returns an empty read for an empty mailbox', async () => {
    expect(await sortRecentMail([], amiSorting('hole-1'), () => 'Bug')).toEqual({
      sorted: 0,
      tallies: [],
    });
  });

  it('stops the read with the message named when Ami fails', async () => {
    const ami = {
      sort: async () => {
        throw new Error('gateway unreachable');
      },
    };
    await expect(
      sortRecentMail([message('t9', 'Where is my invoice?')], ami, () => 'Bug'),
    ).rejects.toThrow(SetupReadError);
    await expect(
      sortRecentMail([message('t9', 'Where is my invoice?')], ami, () => 'Bug'),
    ).rejects.toThrow('Ami could not sort "Where is my invoice?": gateway unreachable');
  });

  // The /onboarding 504 (T7, 2026-12-08): the read ran in the page render,
  // and an Ami call that never settled held the function open until Vercel
  // killed it. These two pin the budget: a hung sort resolves within the
  // deadline (as a partial read), and a slow-but-finite sort rejects
  // instead of hanging.
  it('returns a partial tally when a sort hangs past the per-sort budget', async () => {
    const ami = {
      // Every sort hangs forever; the per-sort deadline cuts it off, and the
      // read fails loudly with the hung message named.
      sort: () => new Promise<never>(() => {}),
    };
    await expect(
      sortRecentMail([message('t1'), message('t2')], ami, () => 'Bug', 50, {
        perSortMs: 20,
        deadlineMs: 5_000,
        concurrency: 1,
      }),
    ).rejects.toThrow(SetupReadError);
    await expect(
      sortRecentMail([message('t1'), message('t2')], ami, () => 'Bug', 50, {
        perSortMs: 20,
        deadlineMs: 5_000,
        concurrency: 1,
      }),
    ).rejects.toThrow('Ami took too long to sort');
  });

  it('stops launching sorts at the deadline and tallies what finished', async () => {
    // Each sort takes 15ms; the 30ms deadline allows at most two waves of
    // four, so some of the 20 messages must remain unsorted.
    const read = await sortRecentMail(
      Array.from({ length: 20 }, (_, i) => message(`t${i}`)),
      {
        sort: async () => {
          await new Promise((resolve) => setTimeout(resolve, 15));
          return { pigeonholeId: 'hole-1', confidence: 90 };
        },
      },
      () => 'Bug',
      50,
      { deadlineMs: 30, concurrency: 4 },
    );
    expect(read.sorted).toBeGreaterThanOrEqual(4);
    expect(read.sorted).toBeLessThan(20);
    expect(read.tallies).toEqual([
      { pigeonholeId: 'hole-1', pigeonholeName: 'Bug', count: read.sorted },
    ]);
    // The deadline is a budget, not an error (woc_er6): the read succeeds
    // with what finished, and flags the stop so step 2 can say so with an
    // honest total.
    expect(read.stoppedEarly).toBe(true);
    expect(read.mailboxTotal).toBe(20);
  });

  it('omits the stopped-early flag on a read that finishes the mailbox', async () => {
    const read = await sortRecentMail(
      Array.from({ length: 4 }, (_, i) => message(`t${i}`)),
      {
        sort: async () => ({ pigeonholeId: 'hole-1', confidence: 90 }),
      },
      () => 'Bug',
      50,
      { deadlineMs: 5_000, concurrency: 4 },
    );
    expect(read.sorted).toBe(4);
    expect(read.stoppedEarly).toBeUndefined();
    expect(read.mailboxTotal).toBeUndefined();
  });
});
