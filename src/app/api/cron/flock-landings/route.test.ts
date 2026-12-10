import { afterEach, describe, expect, it, vi } from 'vitest';

import { flockLandingsConnectors } from '@/core/flocks/connectors';
import { checkAllFlockLandings } from '@/core/flocks/service';
import { getDb } from '@/db';
import { createGithubDouble } from '@/emulated/github-double';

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
  it('runs the sweep with the per-workspace GitHub and Gmail builders', async () => {
    const github = createGithubDouble();
    mockedConnectors.mockReturnValue({
      githubConnectorForWorkspace: vi.fn().mockResolvedValue(github),
      gmailConnectorForWorkspace: vi.fn().mockResolvedValue(undefined),
      delivery: {},
    });
    mockedCheck.mockResolvedValue({ landed: ['flock-1'], notes: 2, failed: 0 });

    const response = await GET(cronRequest());

    expect(response.status).toBe(200);
    expect(mockedCheck).toHaveBeenCalledWith(getDb(), expect.any(Function), expect.any(Function));
    await expect(response.json()).resolves.toEqual({
      landed: ['flock-1'],
      notes: 2,
      failed: 0,
    });
  });

  it('still runs the sweep when a workspace has no GitHub connector', async () => {
    mockedConnectors.mockReturnValue({
      githubConnectorForWorkspace: vi.fn().mockResolvedValue(null),
      gmailConnectorForWorkspace: vi.fn().mockResolvedValue(undefined),
      delivery: {},
    });
    mockedCheck.mockResolvedValue({ landed: [], notes: 0, failed: 0 });

    const response = await GET(cronRequest());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ landed: [], notes: 0, failed: 0 });
  });

  it('rethrows an unexpected connector failure instead of swallowing it', async () => {
    mockedConnectors.mockImplementation(() => {
      throw new Error('database unreachable');
    });

    await expect(GET(cronRequest())).rejects.toThrow('database unreachable');
    expect(mockedCheck).not.toHaveBeenCalled();
  });
});
