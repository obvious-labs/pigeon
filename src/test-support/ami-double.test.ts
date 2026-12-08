import { describe, expect, it, vi } from 'vitest';
import type { LookupProvider } from '@/integrations/ami/types';
import { AdapterFaultError } from '@/integrations/faults';
import { createAmiDouble, type AmiSorting } from './ami-double';

describe('the Ami model double', () => {
  it('sorts into a configured pigeonhole with a configurable confidence', async () => {
    const sorting: AmiSorting = { pigeonholeId: 'billing', confidence: 61 };
    const ami = createAmiDouble({ sorting });
    await expect(ami.sort({ conversationId: 'c1', text: 'cancel my plan' })).resolves.toEqual({
      pigeonholeId: 'billing',
      confidence: 61,
    });
  });

  it('reports confidences on both sides of the 60% drafting threshold (W-30)', async () => {
    const belowFloor = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 59 } });
    const atFloor = createAmiDouble({ sorting: { pigeonholeId: 'how-to', confidence: 60 } });
    expect((await belowFloor.sort({ conversationId: 'c1', text: 'hi' })).confidence).toBe(59);
    expect((await atFloor.sort({ conversationId: 'c1', text: 'hi' })).confidence).toBe(60);
  });

  it('rejects a confidence outside 0-100', () => {
    const ami = createAmiDouble();
    expect(() => ami.setSorting({ pigeonholeId: 'how-to', confidence: 101 })).toThrow(/0 to 100/);
    expect(() => ami.setSorting({ pigeonholeId: 'how-to', confidence: -1 })).toThrow(/0 to 100/);
    expect(() => ami.setSorting({ pigeonholeId: 'how-to', confidence: 59.5 })).toThrow(/0 to 100/);
  });

  it('drafts the configured text', async () => {
    const ami = createAmiDouble({ draftText: 'Sorry about that — a refund is on the way.' });
    const outcome = await ami.draft({
      conversationId: 'c1',
      text: 'I want my money back',
      context: [],
    });
    expect(outcome.text).toBe('Sorry about that — a refund is on the way.');
  });

  it('answers connector lookups with facts from the requested provider only', async () => {
    const ami = createAmiDouble({
      facts: [
        { provider: 'stripe', summary: 'On the Flock plan since March' },
        { provider: 'github', summary: 'Issue #212 is open' },
      ],
    });
    await expect(ami.lookup({ provider: 'stripe', query: 'plan' })).resolves.toEqual([
      { provider: 'stripe', summary: 'On the Flock plan since March' },
    ]);
    await expect(ami.lookup({ provider: 'notion', query: 'plan' })).resolves.toEqual([]);
  });

  it('answers lookups for every supported connector provider', async () => {
    const ami = createAmiDouble();
    const providers: LookupProvider[] = ['stripe', 'github', 'notion'];
    for (const provider of providers) {
      await expect(ami.lookup({ provider, query: 'anything' })).resolves.toEqual([]);
    }
  });

  it('models the model being down via the failure switch (W-33, W-37)', async () => {
    const ami = createAmiDouble();
    ami.switches.failWith('down', 'The model is down.');
    await expect(ami.sort({ conversationId: 'c1', text: 'hi' })).rejects.toThrow(AdapterFaultError);
    await expect(
      ami.draft({ conversationId: 'c1', text: 'hi', context: [] }),
    ).rejects.toMatchObject({
      fault: { kind: 'down', message: 'The model is down.' },
    });
    // Ami catches up when the model is back.
    ami.switches.reset();
    await expect(ami.sort({ conversationId: 'c1', text: 'hi' })).resolves.toBeTruthy();
  });

  it('can be made slow', async () => {
    // Deterministic: the mocked clock ticks only when advanced, so the
    // elapsed-time assertion can never flake on scheduler or load jitter.
    vi.useFakeTimers();
    try {
      const ami = createAmiDouble();
      ami.switches.respondAfter(20);
      const start = Date.now();
      const sorted = ami.sort({ conversationId: 'c1', text: 'hi' });
      await vi.advanceTimersByTimeAsync(20);
      await sorted;
      expect(Date.now() - start).toBe(20);
    } finally {
      vi.useRealTimers();
    }
  });
});
