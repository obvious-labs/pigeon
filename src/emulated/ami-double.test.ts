import { describe, expect, it, vi } from 'vitest';
import { PIGEONHOLES } from '@/db/seed/data';
import type { LookupProvider } from '@/integrations/ami/types';
import { AdapterFaultError } from '@/integrations/faults';
import { createAmiDouble, scriptedSort, type AmiSorting } from './ami-double';

/** The workspace's holes as the seed plants them, in seed order (Bug first). */
function seedHoles() {
  return PIGEONHOLES.map((hole) => ({
    id: `ph-${hole.key}`,
    name: hole.name,
    description: hole.description,
  }));
}

describe('the Ami model double', () => {
  it('sorts duplicate-charge wording into Billing like the real model would (C-1, T12)', async () => {
    // The C-1 re-walk's exact subjects: both must reach Billing, the seed
    // row's hole, not the first hole in the list (Bug).
    const ami = createAmiDouble({ pigeonholes: seedHoles() });
    // CK-12: the sort outcome carries the reason the panel shows; the stems
    // are the double's real tokenizer output.
    await expect(
      ami.sort({ conversationId: 'c1', text: 'Duplicate charge on my November invoice' }),
    ).resolves.toEqual({
      pigeonholeId: 'ph-billing',
      confidence: 95,
      reason: 'It mentions charg, invoic.',
    });
    await expect(ami.sort({ conversationId: 'c1', text: 'You charged me twice' })).resolves.toEqual(
      { pigeonholeId: 'ph-billing', confidence: 95, reason: 'It mentions charg.' },
    );
  });

  it('classifies from the hole names and descriptions it was given', async () => {
    const ami = createAmiDouble({ pigeonholes: seedHoles() });
    await expect(
      ami.sort({ conversationId: 'c1', text: 'The export button is broken and nothing loads' }),
    ).resolves.toMatchObject({ pigeonholeId: 'ph-bug' });
    await expect(
      ami.sort({ conversationId: 'c1', text: 'Thanks so much, you folks are great' }),
    ).resolves.toMatchObject({ pigeonholeId: 'ph-kind_words' });
  });

  it('falls back to the first hole when no description matches', async () => {
    const ami = createAmiDouble({ pigeonholes: seedHoles() });
    await expect(ami.sort({ conversationId: 'c1', text: 'hello there' })).resolves.toEqual({
      pigeonholeId: 'ph-bug',
      confidence: 95,
      reason: 'Nothing in it matches a pigeonhole, so it lands in the first one.',
    });
  });

  // The Dec 10 production test (todo_G7zCw97E): the reported question class
  // must sort away from the reserved hole, and its escalation complement
  // must still reach it — both at the classifier, whatever the leash does
  // with the sorted hole afterwards.
  it('sorts the reported how-to question class into How-to, not Needs a human', async () => {
    const ami = createAmiDouble({ pigeonholes: seedHoles() });
    // The exact reported question, plus its class: plain product questions
    // asking how to use a thing that already exists.
    for (const question of [
      'How do I connect Slack so my team gets pinged?',
      'How do I add a teammate to my workspace?',
      'How do I rename a pigeonhole?',
      'How do I pause Ami for a day?',
    ]) {
      await expect(ami.sort({ conversationId: 'c1', text: question })).resolves.toMatchObject({
        pigeonholeId: 'ph-how_to',
      });
      expect((await ami.sort({ conversationId: 'c1', text: question })).pigeonholeId).not.toBe(
        'ph-needs_a_human',
      );
    }
  });

  it('sorts an escalation-shaped question into Needs a human (W-29, W-40)', async () => {
    const ami = createAmiDouble({ pigeonholes: seedHoles() });
    // Angry, contractual, account-locked, and a person asked for in so
    // many words — each must reach the reserved hole, keyword matches
    // elsewhere notwithstanding.
    for (const escalation of [
      'This is the second time I am writing and I am furious. I want our contract reviewed by an actual person.',
      'My account is locked and I need a person to help me right now.',
      'I need to speak with someone about our terms before renewal.',
      'Absolutely unacceptable. A real person needs to answer this.',
    ]) {
      await expect(ami.sort({ conversationId: 'c1', text: escalation })).resolves.toMatchObject({
        pigeonholeId: 'ph-needs_a_human',
        reason: 'It needs a person to answer.',
      });
    }
  });

  it('still classifies statements by keyword when no pass answers first', () => {
    // The how-question and escalation passes must not swallow the plain
    // keyword classification the earlier tests pin.
    expect(scriptedSort('Duplicate charge on my November invoice', seedHoles()).pigeonholeId).toBe(
      'ph-billing',
    );
    expect(
      scriptedSort('The export button is broken and nothing loads', seedHoles()).pigeonholeId,
    ).toBe('ph-bug');
  });

  it('keeps an explicitly configured sorting ahead of classification', async () => {
    const ami = createAmiDouble({
      pigeonholes: seedHoles(),
      sorting: { pigeonholeId: 'ph-urgent', confidence: 61 },
    });
    await expect(
      ami.sort({ conversationId: 'c1', text: 'Duplicate charge on my November invoice' }),
    ).resolves.toEqual({ pigeonholeId: 'ph-urgent', confidence: 61 });
    ami.setSorting({ pigeonholeId: 'ph-billing', confidence: 60 });
    await expect(ami.sort({ conversationId: 'c1', text: 'hello there' })).resolves.toEqual({
      pigeonholeId: 'ph-billing',
      confidence: 60,
    });
  });

  it('breaks a keyword-count tie by the earlier match in the message', () => {
    const holes = [
      { id: 'late', name: 'Late', description: 'Anyone upset twice waits here.' },
      { id: 'money', name: 'Money', description: 'Charges, invoices, refunds, plans, and seats.' },
    ];
    // Both holes match one word; 'charged' comes before 'twice'.
    expect(scriptedSort('You charged me twice', holes).pigeonholeId).toBe('money');
  });

  it('answers the default sorting when given no holes and no override', async () => {
    const ami = createAmiDouble();
    await expect(ami.sort({ conversationId: 'c1', text: 'anything' })).resolves.toEqual({
      pigeonholeId: 'how-to',
      confidence: 95,
      reason: 'Nothing in it matches a pigeonhole, so it lands in the first one.',
    });
  });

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
