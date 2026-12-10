import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/core/ami/send', () => ({ dispatchDueDrafts: vi.fn() }));
vi.mock('@/core/ami/connectors', () => ({ amiLiveConnectorsForOrganization: vi.fn() }));
vi.mock('@/core/flocks/landings', () => ({ checkAllFlockLandings: vi.fn() }));
vi.mock('@/core/flocks/connectors', () => ({
  flockLandingsConnectors: vi.fn(() => ({
    githubConnectorForWorkspace: vi.fn(async () => null),
    gmailConnectorForWorkspace: vi.fn(async () => null),
    delivery: {},
  })),
}));

const { dispatchDueDrafts } = await import('@/core/ami/send');
const { checkAllFlockLandings } = await import('@/core/flocks/landings');
const { INTAKE_KICK_WAIT_MS, runIntakeKicks, runSendKick } = await import('./kicks');
const { AMI_COPY } = await import('@/core/ami/copy');

afterEach(() => {
  vi.mocked(dispatchDueDrafts).mockReset();
  vi.mocked(checkAllFlockLandings).mockReset();
  vi.restoreAllMocks();
});

describe('the intake kicks (DB-3)', () => {
  it('flush due sends twice, around the undo window, then check the flock landings', async () => {
    vi.mocked(dispatchDueDrafts).mockResolvedValue({ sent: 0, failed: 0 });
    vi.mocked(checkAllFlockLandings).mockResolvedValue({ landed: [], notes: 0, failed: 0 });

    await runIntakeKicks({} as never, { waitMs: 0 });

    expect(dispatchDueDrafts).toHaveBeenCalledTimes(2);
    expect(checkAllFlockLandings).toHaveBeenCalledTimes(1);
  });

  it('keep the pipeline alive when one sweep fails: log, never throw', async () => {
    vi.mocked(dispatchDueDrafts).mockRejectedValue(new Error('send sweep down'));
    vi.mocked(checkAllFlockLandings).mockResolvedValue({ landed: [], notes: 0, failed: 0 });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(runIntakeKicks({} as never, { waitMs: 0 })).resolves.toBeUndefined();
    expect(checkAllFlockLandings).toHaveBeenCalledTimes(1);
    errorSpy.mockRestore();
  });

  it('keep the pipeline alive when the flock check fails, and still flush sends', async () => {
    vi.mocked(dispatchDueDrafts).mockResolvedValue({ sent: 1, failed: 0 });
    vi.mocked(checkAllFlockLandings).mockRejectedValue(new Error('github down'));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(runIntakeKicks({} as never, { waitMs: 0 })).resolves.toBeUndefined();
    expect(dispatchDueDrafts).toHaveBeenCalledTimes(2);
    errorSpy.mockRestore();
  });
});

describe('the send kick (DB-3)', () => {
  it('flushes due sends without the flock check', async () => {
    vi.mocked(dispatchDueDrafts).mockResolvedValue({ sent: 0, failed: 0 });

    await runSendKick({} as never, { waitMs: 0 });

    expect(dispatchDueDrafts).toHaveBeenCalledTimes(2);
    expect(checkAllFlockLandings).not.toHaveBeenCalled();
  });
});

describe('the kick wait (DB-3)', () => {
  it('is one undo window plus a second, so a draft this request just approved is due', () => {
    expect(INTAKE_KICK_WAIT_MS).toBe((AMI_COPY.undoWindowSeconds + 1) * 1000);
  });
});
