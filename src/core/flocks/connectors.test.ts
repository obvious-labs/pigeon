import { afterEach, describe, expect, it, vi } from 'vitest';

import { flockLandingsConnectors } from './connectors';
import type { AnyDb } from '@/data-access/types';
import { getEnv } from '@/env';

vi.mock('@/env', () => ({ getEnv: vi.fn() }));

const mockedEnv = vi.mocked(getEnv);

afterEach(() => {
  mockedEnv.mockReset();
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
