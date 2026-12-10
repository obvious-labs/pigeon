import { afterEach, describe, expect, it, vi } from 'vitest';

import { flockLiveConnectors, gmailConnectorForWorkspace } from '@/core/flocks/connectors';
import { simulateFlockMerge } from '@/core/flocks/service';
import { getDb } from '@/db';

import { POST } from './route';

vi.mock('@/db', () => ({ getDb: vi.fn() }));
vi.mock('@/core/flocks/connectors', () => ({
  flockLiveConnectors: vi.fn(),
  gmailConnectorForWorkspace: vi.fn(),
}));
vi.mock('@/core/flocks/service', () => ({ simulateFlockMerge: vi.fn() }));
vi.mock('@/env', () => ({ getEnv: () => ({ cronSecret: 'test-secret' }) }));

const mockedLive = vi.mocked(flockLiveConnectors);
const mockedGmail = vi.mocked(gmailConnectorForWorkspace);
const mockedSimulate = vi.mocked(simulateFlockMerge);

/** A request that carries the cron bearer the guard expects. */
function cronRequest(): Request {
  return new Request('https://pigeon.test/api/cron/flock-merge-simulation', {
    method: 'POST',
    headers: { authorization: 'Bearer test-secret' },
    body: JSON.stringify({ flockId: 'flock_1' }),
  });
}

afterEach(() => {
  vi.mocked(getDb).mockReset();
  mockedLive.mockReset();
  mockedGmail.mockReset();
  mockedSimulate.mockReset();
});

describe('POST /api/cron/flock-merge-simulation (W-56c)', () => {
  it('answers 200 on a workspace with no Slack connected (D-1)', async () => {
    // The 500's exact shape: production delivery where the workspace has
    // no Slack row — no connector, no throw, no AdapterNotImplementedError.
    mockedLive.mockResolvedValue({ delivery: { slack: undefined } });
    mockedGmail.mockResolvedValue(undefined);
    mockedSimulate.mockResolvedValue({ ok: true, landed: ['flock_1'], notes: 1, failed: 0 });

    const response = await POST(cronRequest());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      landed: ['flock_1'],
      notes: 1,
      failed: 0,
    });
  });

  it('builds the delivery connectors per workspace inside the simulation', async () => {
    mockedLive.mockResolvedValue({ delivery: { slack: undefined } });
    mockedGmail.mockResolvedValue(undefined);
    mockedSimulate.mockResolvedValue({ ok: true, landed: ['flock_1'], notes: 0, failed: 0 });

    await POST(cronRequest());

    expect(mockedSimulate).toHaveBeenCalledWith(getDb(), expect.any(Function), {
      flockId: 'flock_1',
    });
  });

  it('refuses a request without the cron bearer', async () => {
    const response = await POST(
      new Request('https://pigeon.test/api/cron/flock-merge-simulation', {
        method: 'POST',
        body: JSON.stringify({ flockId: 'flock_1' }),
      }),
    );

    expect(response.status).toBe(401);
    expect(mockedSimulate).not.toHaveBeenCalled();
  });

  it('answers 404 when the flock is not there to simulate', async () => {
    mockedLive.mockResolvedValue({ delivery: { slack: undefined } });
    mockedGmail.mockResolvedValue(undefined);
    mockedSimulate.mockResolvedValue({ ok: false, reason: 'not_found' });

    const response = await POST(cronRequest());

    expect(response.status).toBe(404);
  });
});
