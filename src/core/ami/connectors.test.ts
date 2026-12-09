import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Mode dispatch at the edge (decision 0008): the adapters own mode and
 * refuse a mode they have no real implementation for; the edge degrades —
 * an unimplemented connector is absent from the set, never thrown into a
 * render path or cron.
 */

async function liveConnectorsWithAppEnv(appEnv: 'ci' | 'production') {
  vi.resetModules();
  vi.doMock('@/env', () => ({
    getEnv: () => ({ appEnv }),
  }));
  const { amiLiveConnectors } = await import('./connectors');
  return amiLiveConnectors();
}

describe('amiLiveConnectors under the environment adapter matrix', () => {
  afterEach(() => {
    vi.doUnmock('@/env');
    vi.resetModules();
  });

  it('builds the emulated doubles in emulated mode (CI, sandbox)', async () => {
    const connectors = await liveConnectorsWithAppEnv('ci');
    expect(connectors.stripe).toBeDefined();
    expect(connectors.gmail).toBeDefined();
    expect(connectors.slack).toBeDefined();
  });

  it('in production mode an unimplemented connector is absent, never thrown (regression: the conversation-detail 500, PR #61)', async () => {
    const connectors = await liveConnectorsWithAppEnv('production');
    // Stripe's real test-mode adapter builds without throwing (#74); Slack
    // has no real production adapter yet, and Gmail's real adapter refuses
    // without the consent token. Both must be absent from the set, never
    // thrown into a render path or cron.
    expect(connectors.stripe).toBeDefined();
    expect(connectors.slack).toBeUndefined();
    expect(connectors.gmail).toBeUndefined();
  });
});
