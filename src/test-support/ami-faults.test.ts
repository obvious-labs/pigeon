import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AdapterFaultError } from '@/integrations/faults';
import { createAmiDouble } from './ami-double';
import { amiFaultState, armAmiFault, resetAmiFault } from './ami-faults';

/**
 * The shared AI-model fault (decision 0010's "Model down (W-33, W-37)"
 * mechanism row) must behave like the other shared faults: armed through
 * the dev fault route, consulted by the double on every gated call, and
 * shared between separately-loaded module copies — Next.js bundles each
 * server entry separately, so the route's copy of this module and the
 * answer path's copy are different instances (the T7 finding).
 */

describe('the shared AI fault state', () => {
  beforeEach(() => {
    resetAmiFault();
  });

  it('starts unarmed', () => {
    expect(amiFaultState()).toBeUndefined();
  });

  it('arms and resets across calls', () => {
    armAmiFault('down', 'The model is down.');
    expect(amiFaultState()).toEqual({ kind: 'down', message: 'The model is down.' });
    resetAmiFault();
    expect(amiFaultState()).toBeUndefined();
  });

  it('shares the armed fault between separately-loaded copies', async () => {
    const routeCopy = await import('./ami-faults');
    routeCopy.armAmiFault('down');

    vi.resetModules();
    const doubleCopy = await import('./ami-faults');

    expect(doubleCopy.amiFaultState()).toEqual({ kind: 'down', message: undefined });
    expect(doubleCopy.takeAmiFault()?.kind).toBe('down');

    doubleCopy.resetAmiFault();
    expect(routeCopy.amiFaultState()).toBeUndefined();
  });
});

describe('the Ami double under the shared fault', () => {
  beforeEach(() => {
    resetAmiFault();
  });

  it('fails every gated call with the model-down fault while armed (W-33, W-37)', async () => {
    const ami = createAmiDouble();
    armAmiFault('down');
    await expect(ami.sort({ conversationId: 'c1', text: 'hi' })).rejects.toThrow(AdapterFaultError);
    await expect(
      ami.draft({ conversationId: 'c1', text: 'hi', context: [] }),
    ).rejects.toMatchObject({
      fault: { kind: 'down', message: 'The AI model is not responding right now.' },
    });
    await expect(ami.lookup({ provider: 'stripe', query: 'x' })).rejects.toThrow(AdapterFaultError);

    // Disarms cleanly: the scripted behavior returns untouched.
    resetAmiFault();
    await expect(ami.sort({ conversationId: 'c1', text: 'hi' })).resolves.toBeTruthy();
    await expect(ami.draft({ conversationId: 'c1', text: 'hi', context: [] })).resolves.toEqual({
      text: 'Here is a starting point for your reply.',
    });
  });

  it('carries a custom message through the fault', async () => {
    const ami = createAmiDouble();
    armAmiFault('down', 'The gateway timed out.');
    await expect(
      ami.draft({ conversationId: 'c1', text: 'hi', context: [] }),
    ).rejects.toMatchObject({ fault: { kind: 'down', message: 'The gateway timed out.' } });
  });
});
