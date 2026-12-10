import { afterEach, describe, expect, it, vi } from 'vitest';

import { flockLandingsConnectors, flockLiveConnectors } from './connectors';
import type { AnyDb } from '@/data-access/types';
import { getEnv } from '@/env';

vi.mock('@/env', () => ({ getEnv: vi.fn() }));
vi.mock('@/data-access/setup', () => ({ getConnector: vi.fn() }));

const mockedEnv = vi.mocked(getEnv);
const { getConnector } = vi.mocked(await import('@/data-access/setup'));

afterEach(() => {
  mockedEnv.mockReset();
  vi.mocked(getConnector).mockReset();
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
  it('reads the workspace Slack row and builds the connector from its token', async () => {
    mockedEnv.mockReturnValue({ appEnv: 'production' } as ReturnType<typeof getEnv>);
    vi.mocked(getConnector).mockResolvedValue({
      state: 'connected',
      accessToken: 'xoxb-live-token',
    } as Awaited<ReturnType<typeof getConnector>>);

    const live = await flockLiveConnectors({} as AnyDb, 'org_1');

    expect(vi.mocked(getConnector)).toHaveBeenCalledWith({} as AnyDb, {
      organizationId: 'org_1',
      kind: 'slack',
    });
    expect(live.delivery.slack).toBeDefined();
  });

  it('degrades to no Slack connector when the workspace has none, never throwing (D-1)', async () => {
    // The 500's shape: production mode and a workspace with no Slack row.
    mockedEnv.mockReturnValue({ appEnv: 'production' } as ReturnType<typeof getEnv>);
    vi.mocked(getConnector).mockResolvedValue(
      undefined as Awaited<ReturnType<typeof getConnector>>,
    );

    const live = await flockLiveConnectors({} as AnyDb, 'org_2');

    expect(live.delivery.slack).toBeUndefined();
  });

  it('still runs the scripted double in emulated mode without a connector row', async () => {
    mockedEnv.mockReturnValue({ appEnv: 'ci' } as ReturnType<typeof getEnv>);
    vi.mocked(getConnector).mockResolvedValue(
      undefined as Awaited<ReturnType<typeof getConnector>>,
    );

    const live = await flockLiveConnectors({} as AnyDb, 'org_3');

    expect(live.delivery.slack).toBeDefined();
  });
});
