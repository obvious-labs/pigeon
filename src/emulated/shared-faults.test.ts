import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  armBillingDecline,
  armSharedFault,
  billingDeclineArmedState,
  resetBillingDecline,
  resetSharedFault,
  sharedFaultDecision,
  sharedFaultState,
  takeBillingDecline,
} from './shared-faults';

/**
 * The dev-only fault switch (decision 0010, K-11's forceable failure) must
 * refuse to exist by default: no flag, no route — a 404 indistinguishable
 * from a missing path. Sandbox arms with ALLOW_FAULT_SWITCHES, preview
 * only with ALLOW_PREVIEW_FAULT_SWITCHES, production and CI refuse even
 * with both flags set. The decision is pure so this proof needs no
 * environment wiring.
 */

describe('the shared fault decision', () => {
  it('refuses while no flag is set — the default everywhere', () => {
    expect(
      sharedFaultDecision({
        appEnv: 'sandbox',
        allowFaultSwitches: false,
        allowPreviewFaultSwitches: false,
      }),
    ).toBe('refuse');
    expect(
      sharedFaultDecision({
        appEnv: 'preview',
        allowFaultSwitches: false,
        allowPreviewFaultSwitches: false,
      }),
    ).toBe('refuse');
    expect(
      sharedFaultDecision({
        appEnv: 'production',
        allowFaultSwitches: false,
        allowPreviewFaultSwitches: false,
      }),
    ).toBe('refuse');
  });

  it('allows the route in the sandbox with ALLOW_FAULT_SWITCHES set', () => {
    expect(
      sharedFaultDecision({
        appEnv: 'sandbox',
        allowFaultSwitches: true,
        allowPreviewFaultSwitches: false,
      }),
    ).toBe('allow');
    // The preview flag does not arm the sandbox — each environment has its
    // own flag, so a preview setting cannot leak onto local machines.
    expect(
      sharedFaultDecision({
        appEnv: 'sandbox',
        allowFaultSwitches: false,
        allowPreviewFaultSwitches: true,
      }),
    ).toBe('refuse');
  });

  it('allows preview only with ALLOW_PREVIEW_FAULT_SWITCHES set', () => {
    // ALLOW_FAULT_SWITCHES alone must not arm preview: resolveKeys treats
    // preview as deployed, so the switch is preview-only, not
    // 'deployed'-scoped.
    expect(
      sharedFaultDecision({
        appEnv: 'preview',
        allowFaultSwitches: true,
        allowPreviewFaultSwitches: false,
      }),
    ).toBe('refuse');
    expect(
      sharedFaultDecision({
        appEnv: 'preview',
        allowFaultSwitches: false,
        allowPreviewFaultSwitches: true,
      }),
    ).toBe('allow');
    expect(
      sharedFaultDecision({
        appEnv: 'preview',
        allowFaultSwitches: true,
        allowPreviewFaultSwitches: true,
      }),
    ).toBe('allow');
  });

  it('refuses on production and CI even with both flags set', () => {
    for (const appEnv of ['ci', 'production'] as const) {
      expect(
        sharedFaultDecision({ appEnv, allowFaultSwitches: true, allowPreviewFaultSwitches: true }),
      ).toBe('refuse');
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

describe('the shared billing decline', () => {
  beforeEach(() => {
    resetBillingDecline();
  });

  it('starts unarmed', () => {
    expect(billingDeclineArmedState()).toBe(false);
    expect(takeBillingDecline()).toBe(false);
  });

  it('is consumed by the first attempt and then rearms cleanly', () => {
    armBillingDecline();
    expect(billingDeclineArmedState()).toBe(true);
    expect(takeBillingDecline()).toBe(true);
    expect(takeBillingDecline()).toBe(false);
    expect(billingDeclineArmedState()).toBe(false);

    armBillingDecline();
    expect(billingDeclineArmedState()).toBe(true);
  });

  /**
   * The same bundle split the email fault proves above, for the billing
   * decline: the fault route's copy arms, the payment path's copy consults.
   * A module-scope flag fails this — the T9 finding (W-74), where checkout
   * succeeded with the switch showing armed.
   */
  it('shares the armed decline between separately-loaded copies', async () => {
    const routeCopy = await import('./shared-faults');
    routeCopy.armBillingDecline();

    vi.resetModules();
    const paymentCopy = await import('./shared-faults');

    expect(paymentCopy.billingDeclineArmedState()).toBe(true);
    expect(paymentCopy.takeBillingDecline()).toBe(true);
    expect(paymentCopy.takeBillingDecline()).toBe(false);

    paymentCopy.resetBillingDecline();
    expect(routeCopy.billingDeclineArmedState()).toBe(false);
  });
});
