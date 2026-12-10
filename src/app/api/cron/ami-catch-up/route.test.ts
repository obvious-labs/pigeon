import { afterEach, describe, expect, it, vi } from 'vitest';

import { answerUnsortedEverywhere } from '@/core/ami/answer';
import { amiModel, amiLiveConnectorsForOrganization } from '@/core/ami/connectors';
import { dispatchDueDrafts } from '@/core/ami/send';
import { getDb } from '@/db';

import { GET } from './route';

vi.mock('@/db', () => ({ getDb: vi.fn() }));
vi.mock('@/core/ami/connectors', () => ({
  amiModel: vi.fn(),
  amiLiveConnectorsForOrganization: vi.fn(),
}));
vi.mock('@/core/ami/answer', () => ({ answerUnsortedEverywhere: vi.fn() }));
vi.mock('@/core/ami/send', () => ({ dispatchDueDrafts: vi.fn() }));

const mockedAnswer = vi.mocked(answerUnsortedEverywhere);
const mockedAmiModel = vi.mocked(amiModel);

/** A request that carries the cron bearer the guard expects. */
function cronRequest(): Request {
  return new Request('https://pigeon.test/api/cron/ami-catch-up', {
    headers: { authorization: 'Bearer test-secret' },
  });
}

vi.mock('@/env', () => ({ getEnv: () => ({ cronSecret: 'test-secret' }) }));

afterEach(() => {
  vi.mocked(getDb).mockReset();
  mockedAmiModel.mockReset();
  mockedAnswer.mockReset();
  vi.mocked(dispatchDueDrafts).mockReset();
});

describe('GET /api/cron/ami-catch-up', () => {
  it('runs the catch-up sweep, building the model per workspace', async () => {
    mockedAmiModel.mockResolvedValue({} as Awaited<ReturnType<typeof amiModel>>);
    mockedAnswer.mockResolvedValue({ workspaces: 2, sorted: 3, skipped: 1, failed: 0 });
    vi.mocked(dispatchDueDrafts).mockResolvedValue({ sent: 1, failed: 0 });

    const response = await GET(cronRequest());

    expect(response.status).toBe(200);
    expect(mockedAnswer).toHaveBeenCalledWith(getDb(), expect.any(Function));
    // The dispatch half (DB-3): the catch-up cron also sends drafts whose
    // undo window closed with no further request — the kicks' safety net.
    expect(dispatchDueDrafts).toHaveBeenCalledWith(getDb(), amiLiveConnectorsForOrganization);
    await expect(response.json()).resolves.toEqual({
      workspaces: 2,
      sorted: 3,
      skipped: 1,
      failed: 0,
      dispatched: { sent: 1, failed: 0 },
    });
  });

  it('still answers 200 with an honest empty result when nothing waits', async () => {
    mockedAnswer.mockResolvedValue({ workspaces: 0, sorted: 0, skipped: 0, failed: 0 });
    vi.mocked(dispatchDueDrafts).mockResolvedValue({ sent: 0, failed: 0 });

    const response = await GET(cronRequest());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      workspaces: 0,
      sorted: 0,
      skipped: 0,
      failed: 0,
      dispatched: { sent: 0, failed: 0 },
    });
  });

  it('refuses a request without the cron bearer', async () => {
    const response = await GET(new Request('https://pigeon.test/api/cron/ami-catch-up'));

    expect(response.status).toBe(401);
    expect(mockedAnswer).not.toHaveBeenCalled();
  });

  it('rethrows an unexpected failure instead of swallowing it', async () => {
    mockedAnswer.mockRejectedValue(new Error('database unreachable'));

    await expect(GET(cronRequest())).rejects.toThrow('database unreachable');
  });
});
