import { afterEach, describe, expect, it, vi } from 'vitest';

import { flockLandingsConnectors } from './connectors';
import { getEnv } from '@/env';

vi.mock('@/env', () => ({ getEnv: vi.fn() }));

const mockedEnv = vi.mocked(getEnv);

afterEach(() => {
  mockedEnv.mockReset();
});

describe('flockLandingsConnectors', () => {
  it('returns the emulated connectors in emulated mode', () => {
    mockedEnv.mockReturnValue({ appEnv: 'ci' } as ReturnType<typeof getEnv>);

    const { github, delivery } = flockLandingsConnectors();

    expect(github).not.toBeNull();
    expect(delivery.slack).toBeDefined();
    expect(delivery.email).toBeDefined();
  });

  it('returns a null GitHub and undefined Slack connector in production mode (decision 0008)', () => {
    mockedEnv.mockReturnValue({
      appEnv: 'production',
      resendApiKey: 're_live_abc123',
    } as ReturnType<typeof getEnv>);

    const { github, delivery } = flockLandingsConnectors();

    expect(github).toBeNull();
    expect(delivery.slack).toBeUndefined();
    expect(delivery.email).toBeDefined();
  });
});
