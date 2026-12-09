import { describe, expect, it } from 'vitest';

import { fetchWithDeadline, raceDeadline } from './deadline';

/**
 * The deadline helpers (the /onboarding 504, T7, 2026-12-08): an await that
 * never settles must reject within its budget instead of holding the caller
 * — and the function it was waiting on — open until Vercel kills it.
 */

describe('raceDeadline', () => {
  it('resolves with the promise when it settles within the budget', async () => {
    await expect(raceDeadline(Promise.resolve('ok'), 1_000, () => new Error('late'))).resolves.toBe(
      'ok',
    );
  });

  it('rejects with the timeout error when the promise never settles', async () => {
    await expect(
      raceDeadline(new Promise<never>(() => {}), 20, () => new Error('timed out')),
    ).rejects.toThrow('timed out');
  });
});

describe('fetchWithDeadline', () => {
  it('passes the response through when the fetch settles in time', async () => {
    const response = await fetchWithDeadline(
      (async () => new Response('{"ok":true}')) as typeof fetch,
      'https://example.test',
      {},
      1_000,
      () => new Error('late'),
    );
    expect(response.ok).toBe(true);
  });

  it('aborts a hung fetch at the budget', async () => {
    let aborted: AbortSignal | null | undefined;
    const hung: typeof fetch = (_url, init) => {
      aborted = init?.signal;
      return new Promise<never>(() => {});
    };
    await expect(
      fetchWithDeadline(hung, 'https://example.test', {}, 20, () => new Error('timed out')),
    ).rejects.toThrow('timed out');
    expect(aborted?.aborted).toBe(true);
  });
});
