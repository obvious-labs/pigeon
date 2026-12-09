import { afterEach, describe, expect, it, vi } from 'vitest';

import { flockLandingsConnectors } from '@/core/flocks/connectors';
import { checkAllFlockLandings } from '@/core/flocks/service';
import { getDb } from '@/db';
import { createGithubDouble } from '@/test-support/github-double';

import { GET } from './route';

vi.mock('@/db', () => ({ getDb: vi.fn() }));
vi.mock('@/core/flocks/connectors', () => ({ flockLandingsConnectors: vi.fn() }));
vi.mock('@/core/flocks/service', () => ({ checkAllFlockLandings: vi.fn() }));

const mockedConnectors = vi.mocked(flockLandingsConnectors);
const mockedCheck = vi.mocked(checkAllFlockLandings);

/** A request that carries the cron bearer the guard expects. */
function cronRequest(): Request {
  return new Request('https://pigeon.test/api/cron/flock-landings', {
    headers: { authorization: 'Bearer test-secret' },
  });
}

vi.mock('@/env', () => ({ getEnv: () => ({ cronSecret: 'test-secret' }) }));

afterEach(() => {
  vi.mocked(getDb).mockReset();
  mockedConnectors.mockReset();
  mockedCheck.mockReset();
});

describe('GET /api/cron/flock-landings', () => {
  it('skips with a logged no-op when the real GitHub adapter is absent (decision 0008)', async () => {
    mockedConnectors.mockReturnValue({
      github: null,
      delivery: {},
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const response = await GET(cronRequest());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      skipped: 'github-adapter',
      landed: [],
      notes: 0,
      failed: 0,
    });
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('[flock-landings] skipped'),
    );
    expect(mockedCheck).not.toHaveBeenCalled();
  });

  it('still runs the sweep through the emulated connector', async () => {
    const github = createGithubDouble();
    mockedConnectors.mockReturnValue({ github, delivery: {} });
    mockedCheck.mockResolvedValue({ landed: ['flock-1'], notes: 2, failed: 0 });

    const response = await GET(cronRequest());

    expect(response.status).toBe(200);
    expect(mockedCheck).toHaveBeenCalledWith(getDb(), github, {});
    await expect(response.json()).resolves.toEqual({
      landed: ['flock-1'],
      notes: 2,
      failed: 0,
    });
  });

  it('rethrows an unexpected connector failure instead of swallowing it', async () => {
    mockedConnectors.mockImplementation(() => {
      throw new Error('database unreachable');
    });

    await expect(GET(cronRequest())).rejects.toThrow('database unreachable');
    expect(mockedCheck).not.toHaveBeenCalled();
  });
});
