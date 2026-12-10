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
  it('returns the emulated delivery connectors in emulated mode', () => {
    mockedEnv.mockReturnValue({ appEnv: 'ci' } as ReturnType<typeof getEnv>);

    const wiring = flockLandingsConnectors({} as AnyDb);

    expect(wiring.githubConnectorForWorkspace).toBeInstanceOf(Function);
    expect(wiring.delivery.slack).toBeDefined();
    expect(wiring.delivery.email).toBeDefined();
  });

  it('builds no delivery Slack connector in production when none exists (decision 0008)', () => {
    mockedEnv.mockReturnValue({
      appEnv: 'production',
      resendApiKey: 're_live_abc123',
      // Production demands the SMTP credentials (decision 0024), so the
      // mocked env carries them or the email connector would refuse to build.
      smtpUser: 'pigeon@trypigeon.app',
      smtpPass: 'app-password',
    } as ReturnType<typeof getEnv>);

    const wiring = flockLandingsConnectors({} as AnyDb);

    expect(wiring.delivery.slack).toBeUndefined();
    expect(wiring.delivery.email).toBeDefined();
  });
});
