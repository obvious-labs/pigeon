import { afterEach, describe, expect, it, vi } from 'vitest';

import { flockLandingsConnectors, flockLiveConnectors } from './connectors';
import type { AnyDb } from '@/data-access/types';
import { getEnv } from '@/env';

vi.mock('@/env', () => ({ getEnv: vi.fn() }));
vi.mock('@/core/connectors/credentials', () => ({ readConnectorAccessToken: vi.fn() }));

const mockedEnv = vi.mocked(getEnv);
const { readConnectorAccessToken } = vi.mocked(await import('@/core/connectors/credentials'));

afterEach(() => {
  mockedEnv.mockReset();
  vi.mocked(readConnectorAccessToken).mockReset();
});

describe('flockLandingsConnectors', () => {
  it('returns the global Slack connector and the per-workspace Gmail builder in emulated mode', () => {
    mockedEnv.mockReturnValue({ appEnv: 'ci' } as ReturnType<typeof getEnv>);

    const wiring = flockLandingsConnectors({} as AnyDb);

    expect(wiring.githubConnectorForWorkspace).toBeInstanceOf(Function);
    expect(wiring.gmailConnectorForWorkspace).toBeInstanceOf(Function);
    expect(wiring.delivery.slack).toBeDefined();
  });

  it('builds no delivery Slack connector in production when none exists (decision 0008)', () => {
    mockedEnv.mockReturnValue({
      appEnv: 'production',
      resendApiKey: 're_live_abc123',
    } as ReturnType<typeof getEnv>);

    const wiring = flockLandingsConnectors({} as AnyDb);

    expect(wiring.delivery.slack).toBeUndefined();
  });
});

describe('flockLiveConnectors (D-1)', () => {
  it('reads the workspace Slack token through the credentials seam and builds the connector', async () => {
    mockedEnv.mockReturnValue({ appEnv: 'production' } as ReturnType<typeof getEnv>);
    vi.mocked(readConnectorAccessToken).mockResolvedValue('xoxb-live-token');

    const live = await flockLiveConnectors({} as AnyDb, 'org_1');

    expect(vi.mocked(readConnectorAccessToken)).toHaveBeenCalledWith({} as AnyDb, {
      organizationId: 'org_1',
      kind: 'slack',
    });
    expect(live.delivery.slack).toBeDefined();
  });

  it('degrades to no Slack connector when the workspace has none, never throwing (D-1)', async () => {
    // The 500's shape: production mode and a workspace with no Slack row.
    mockedEnv.mockReturnValue({ appEnv: 'production' } as ReturnType<typeof getEnv>);
    vi.mocked(readConnectorAccessToken).mockResolvedValue(undefined);

    const live = await flockLiveConnectors({} as AnyDb, 'org_2');

    expect(live.delivery.slack).toBeUndefined();
  });

  it('still runs the scripted double in emulated mode without a connector row', async () => {
    mockedEnv.mockReturnValue({ appEnv: 'ci' } as ReturnType<typeof getEnv>);
    vi.mocked(readConnectorAccessToken).mockResolvedValue(undefined);

    const live = await flockLiveConnectors({} as AnyDb, 'org_3');

    expect(live.delivery.slack).toBeDefined();
  });
});
