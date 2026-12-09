import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  armConnectorFault,
  connectorFaultState,
  resetConnectorFault,
  takeConnectorFault,
} from './connector-faults';

/**
 * The checker-facing connector fault (decision 0010's W-59 row): armed
 * through the dev fault route, consulted by the connect flows. The route
 * handler and the actions graph are separate Next.js server bundles, each
 * with its own copy of this module — so the armed state must cross module
 * instances (it lives on globalThis), or the fault never reaches the
 * connect flow and W-59 cannot be walked (the T7 finding).
 */

beforeEach(() => {
  resetConnectorFault();
});

describe('the connector fault state', () => {
  it('starts unarmed', () => {
    expect(connectorFaultState()).toBeUndefined();
    expect(takeConnectorFault('stripe')).toBeUndefined();
  });

  it('arms and resets across calls', () => {
    armConnectorFault('stripe', 'revoked');
    expect(connectorFaultState()).toEqual({
      target: 'stripe',
      kind: 'revoked',
      message: undefined,
    });
    expect(takeConnectorFault('stripe')?.kind).toBe('revoked');
    resetConnectorFault();
    expect(connectorFaultState()).toBeUndefined();
  });

  it('scopes a targeted fault to its connector kind', () => {
    armConnectorFault('stripe', 'revoked');
    expect(takeConnectorFault('notion')).toBeUndefined();
  });

  it('serves an untargeted fault to every kind', () => {
    armConnectorFault(undefined, 'down');
    expect(takeConnectorFault('stripe')?.kind).toBe('down');
  });

  it('defaults the message when the armer passed none', () => {
    armConnectorFault('stripe', 'revoked');
    expect(takeConnectorFault('stripe')?.message).toContain('could not be reached');
  });
});

describe('the armed state across module instances', () => {
  /**
   * The bundle split itself: re-import the module into a fresh registry
   * (what Next.js's per-entry bundles do to this file in production) and
   * arm through one copy, consult through the other. A module-scope
   * `armed` fails this — globalThis passes it.
   */
  it('shares the armed fault between separately-loaded copies', async () => {
    const routeCopy = await import('./connector-faults');
    routeCopy.armConnectorFault('stripe', 'revoked');

    vi.resetModules();
    const actionsCopy = await import('./connector-faults');

    expect(actionsCopy.connectorFaultState()).toEqual({
      target: 'stripe',
      kind: 'revoked',
      message: undefined,
    });
    expect(actionsCopy.takeConnectorFault('stripe')?.kind).toBe('revoked');

    actionsCopy.resetConnectorFault();
    expect(routeCopy.connectorFaultState()).toBeUndefined();
  });
});
