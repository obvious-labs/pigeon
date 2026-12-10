import { describe, expect, it } from 'vitest';

import { createAmiModel } from './index';
import type { CustomerFact, LookupRequest, LookupProvider } from './types';
import { AdapterNotImplementedError } from '../errors';

/**
 * The mode-dispatch seam's lookup wiring (W-22, todo_JIh9oJ6x): a real
 * mode builds the gateway model — whose own lookup refuses, because a
 * gateway model classifies and drafts but gathers no facts — and swaps in
 * the caller-provided connector lookup when one is given. Emulated mode
 * keeps the double's scripted lookup whatever the options say.
 */

function recordingLookup() {
  const calls: LookupProvider[] = [];
  return {
    calls,
    lookup: async (request: LookupRequest): Promise<CustomerFact[]> => {
      calls.push(request.provider);
      return [{ provider: request.provider, summary: `fact for ${request.provider}` }];
    },
  };
}

describe('createAmiModel lookup wiring', () => {
  it('real mode with a connector lookup answers facts through it, not the refusal', async () => {
    const { lookup, calls } = recordingLookup();
    const model = createAmiModel('production', undefined, {
      apiKey: 'key',
      model: 'model',
      lookup,
    });
    const facts = await model.lookup({ provider: 'notion', query: 'refund policy' });
    expect(calls).toEqual(['notion']);
    expect(facts).toEqual([{ provider: 'notion', summary: 'fact for notion' }]);
  });

  it('real mode without a connector lookup keeps the honest refusal', async () => {
    const model = createAmiModel('production', undefined, { apiKey: 'key', model: 'model' });
    // The gateway model's lookup throws synchronously, before a promise exists.
    expect(() => model.lookup({ provider: 'stripe', query: 'q' })).toThrow(
      AdapterNotImplementedError,
    );
  });

  it('emulated mode ignores a provided lookup and keeps the double’s scripted facts', async () => {
    const { lookup, calls } = recordingLookup();
    const model = createAmiModel('emulated', undefined, {
      pigeonholes: [{ id: 'hole-1', name: 'Bug', description: 'Something is broken.' }],
      lookup,
    });
    const facts = await model.lookup({ provider: 'stripe', query: 'q' });
    expect(calls).toEqual([]);
    expect(facts).toEqual([]);
  });
});
