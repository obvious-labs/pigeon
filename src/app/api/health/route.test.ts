import { afterEach, describe, expect, it, vi } from 'vitest';

import { GET } from './route';
import { getDb } from '@/db';

/** A stub connection whose execute answers or throws, per test. */
function stubDb(behavior: () => Promise<unknown>) {
  vi.mocked(getDb).mockReturnValue({
    execute: behavior,
  } as unknown as ReturnType<typeof getDb>);
}

vi.mock('@/db', () => ({ getDb: vi.fn() }));

afterEach(() => {
  vi.mocked(getDb).mockReset();
  vi.restoreAllMocks();
});

describe('GET /api/health', () => {
  it('returns ok when the database answers', async () => {
    stubDb(() => Promise.resolve([{ '1': 1 }]));
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    await expect(response.json()).resolves.toEqual({ status: 'ok' });
  });

  it('returns a failing status when the database rejects', async () => {
    stubDb(() => Promise.reject(new Error('connection refused')));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const response = await GET();
    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
    await expect(response.json()).resolves.toEqual({ status: 'unavailable' });
  });
});
