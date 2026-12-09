import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  armSharedFault,
  resetSharedFault,
  sharedFaultDecision,
  sharedFaultState,
} from './shared-faults';

/**
 * The dev-only fault switch (decision 0010, K-11's forceable failure) must
 * refuse to exist by default: no flag, no route — a 404 indistinguishable
 * from a missing path, on every deployed environment even if someone sets
 * the flag there. The decision is pure so this proof needs no environment
 * wiring.
 */

describe('the shared fault decision', () => {
  it('refuses while the flag is unset — the default everywhere', () => {
    expect(sharedFaultDecision({ appEnv: 'sandbox', allowFaultSwitches: false })).toBe('refuse');
  });

  it('allows the route only in the sandbox with the flag set', () => {
    expect(sharedFaultDecision({ appEnv: 'sandbox', allowFaultSwitches: true })).toBe('allow');
  });

  it('refuses on every deployed environment even with the flag set', () => {
    for (const appEnv of ['ci', 'preview', 'production'] as const) {
      expect(sharedFaultDecision({ appEnv, allowFaultSwitches: true })).toBe('refuse');
    }
  });
});

describe('the shared fault state', () => {
  beforeEach(() => {
    resetSharedFault();
  });

  it('starts unarmed', () => {
    expect(sharedFaultState()).toBeUndefined();
  });

  it('arms and resets across calls', () => {
    armSharedFault('down', 'the provider is down');
    expect(sharedFaultState()).toEqual({ kind: 'down', message: 'the provider is down' });
    resetSharedFault();
    expect(sharedFaultState()).toBeUndefined();
  });

  /**
   * The bundle split itself: re-import the module into a fresh registry
   * (what Next.js's per-entry bundles do to this file — the fault route's
   * copy and the email send path's copy are different instances) and arm
   * through one copy, consult through the other. A module-scope `armed`
   * fails this — globalThis passes it.
   */
  it('shares the armed fault between separately-loaded copies', async () => {
    const routeCopy = await import('./shared-faults');
    routeCopy.armSharedFault('down');

    vi.resetModules();
    const sendCopy = await import('./shared-faults');

    expect(sendCopy.sharedFaultState()).toEqual({ kind: 'down', message: undefined });
    expect(sendCopy.takeSharedFault()?.kind).toBe('down');

    sendCopy.resetSharedFault();
    expect(routeCopy.sharedFaultState()).toBeUndefined();
  });
});
