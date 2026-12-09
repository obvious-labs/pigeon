/**
 * The gmail-sync cron route (OD-5, D3): guarded by the cron bearer, calls
 * the sweep, shapes the JSON — and rethrows an unexpected failure instead
 * of swallowing it.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { syncGmailEverywhere } from '@/core/gmail-sync/service';
import { getDb } from '@/db';

import { GET } from './route';

vi.mock('@/db', () => ({ getDb: vi.fn() }));
vi.mock('@/core/gmail-sync/service', () => ({ syncGmailEverywhere: vi.fn() }));

const mockedSync = vi.mocked(syncGmailEverywhere);

/** A request that carries the cron bearer the guard expects. */
function cronRequest(): Request {
  return new Request('https://pigeon.test/api/cron/gmail-sync', {
    headers: { authorization: 'Bearer test-secret' },
  });
}

vi.mock('@/env', () => ({ getEnv: () => ({ cronSecret: 'test-secret' }) }));

afterEach(() => {
  vi.mocked(getDb).mockReset();
  mockedSync.mockReset();
});

describe('GET /api/cron/gmail-sync', () => {
  it('runs the sweep and reports the honest counts', async () => {
    mockedSync.mockResolvedValue({ workspaces: 2, stored: 3, failed: 0 });

    const response = await GET(cronRequest());

    expect(response.status).toBe(200);
    expect(mockedSync).toHaveBeenCalledWith(getDb());
    await expect(response.json()).resolves.toEqual({ workspaces: 2, stored: 3, failed: 0 });
  });

  it('refuses a request without the cron bearer', async () => {
    const response = await GET(new Request('https://pigeon.test/api/cron/gmail-sync'));

    expect(response.status).toBe(401);
    expect(mockedSync).not.toHaveBeenCalled();
  });

  it('rethrows an unexpected failure instead of swallowing it', async () => {
    mockedSync.mockRejectedValue(new Error('database unreachable'));

    await expect(GET(cronRequest())).rejects.toThrow('database unreachable');
  });
});
