import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Regression (the production stuck-Loading, checker finding C of
 * art_96mJ47sc): the conversation detail page awaited the flush of due
 * drafts before reading any data, and the flush's stale-send sweep is an
 * UPDATE over sending drafts — a row lock another session holds (the
 * dispatch cron's own writes) suspended it with no deadline, and the page
 * streamed its Loading shell forever: no failed request, no console error,
 * only revision polls. Reproduced on a venue at commit 0693409 by holding
 * the row lock: the render blocked for its whole budget while the queue
 * page stayed fine. The fix races the render-path flush against a deadline
 * (the repo's own rule: an await can delay a response, never suspend it —
 * src/integrations/deadline.ts); the dispatch cron is the catch-all.
 */

const neverResolved = new Promise<void>(() => {});
// The flush never reaches the connectors on these paths (the sweep hangs or
// throws first), so a cast double is honest here.
const provider = { stripe: {}, gmail: {}, slack: {} } as never;
const warned: string[] = [];

vi.mock('@/data-access/inbox', () => ({
  // The stale-send sweep: the UPDATE that blocks on a held row lock in
  // production. It never resolves here — the hung await the fix must bound.
  failStaleSendingDrafts: () => neverResolved,
  listDuePendingDrafts: async () => [],
}));
vi.mock('./copy', () => ({ AMI_COPY: { interruptedSend: 'interrupted' } }));

describe('flushDueDraftForConversationWithinBudget (the stuck-Loading fix)', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation((line: string) => {
      warned.push(line);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    warned.length = 0;
  });

  it('resolves past a flush that never settles (a held row lock) instead of suspending', async () => {
    const { flushDueDraftForConversationWithinBudget } = await import('./send');
    // A tiny budget keeps the test fast; the real render budget is 5s.
    const started = Date.now();
    await flushDueDraftForConversationWithinBudget({} as never, provider, {
      organizationId: 'org-1',
      conversationId: 'conv-1',
      budgetMs: 20,
    });
    expect(Date.now() - started).toBeLessThan(2_000);
    expect(warned.join('\n')).toContain('render budget elapsed');
  });

  it('lets a non-deadline fault propagate (never swallow an error)', async () => {
    vi.doMock('@/data-access/inbox', () => ({
      failStaleSendingDrafts: async () => {
        throw new Error('connection refused');
      },
      listDuePendingDrafts: async () => [],
    }));
    vi.resetModules();
    const { flushDueDraftForConversationWithinBudget } = await import('./send');
    await expect(
      flushDueDraftForConversationWithinBudget({} as never, provider, {
        organizationId: 'org-1',
        conversationId: 'conv-1',
        budgetMs: 1_000,
      }),
    ).rejects.toThrow('connection refused');
  });
});
