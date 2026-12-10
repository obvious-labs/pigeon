/**
 * Pins the gateway draft prompt's grounding (AL-4, Q-5): the draft the
 * model returns must know the product (how-to questions get the actual
 * steps, not a stalling question) and never carry an em or en dash, even
 * when the model writes one anyway — the deterministic strip guarantees
 * what the prompt rule only asks for.
 */
import { describe, expect, it } from 'vitest';

import { createGatewayAmiModel, stripDashes } from './gateway';

function must<T>(value: T | undefined | null, what: string): T {
  if (value === undefined || value === null) {
    throw new Error(`${what} missing`);
  }
  return value;
}

/** A recording fetch double: returns the given body, remembers the requests. */
function recordingFetch(body: unknown): {
  fetchImpl: typeof fetch;
  requests: Array<{ url: string; init: RequestInit }>;
} {
  const requests: Array<{ url: string; init: RequestInit }> = [];
  const fetchImpl = (async (url: string | URL, init?: RequestInit) => {
    requests.push({ url: String(url), init: init ?? {} });
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
  return { fetchImpl, requests };
}

/** One draft call against a model that answers with the given text. */
async function draftWithModelReply(text: string): Promise<{
  body: string;
  prompt: string;
  outcome: { text: string; productHelpSteps?: string[] };
}> {
  const { fetchImpl, requests } = recordingFetch({
    choices: [{ message: { content: JSON.stringify({ text }) } }],
  });
  const ami = createGatewayAmiModel(
    {
      apiKey: 'test-key',
      model: 'test-model',
      pigeonholes: [{ id: 'hole-1', name: 'How-to', description: 'questions' }],
      fetchImpl,
    },
    'development',
  );
  const outcome = await ami.draft({
    conversationId: 'cnv-1',
    text: 'How do I add a teammate?',
    context: [],
  });
  const requestBody = JSON.parse(must(requests[0], 'recorded request').init.body as string) as {
    messages: { role: string; content: string }[];
  };
  const systemPrompt = must(
    requestBody.messages.find((message) => message.role === 'system'),
    'system message',
  ).content as string;
  return { body: outcome.text, prompt: systemPrompt, outcome };
}

describe('the gateway draft prompt (AL-4, Q-5)', () => {
  it('the draft prompt carries the product help and the no-em-dash rule', async () => {
    const { prompt } = await draftWithModelReply('Open Settings > Team and add them.');
    // AL-4: the how-to grounding rides the prompt.
    expect(prompt).toContain('Add a teammate');
    expect(prompt).toContain('Rename a pigeonhole');
    // Q-5: the dash ban rides the prompt.
    expect(prompt).toContain('Never use em dashes');
  });

  it('an em dash the model writes anyway is stripped from the draft (Q-5)', async () => {
    const { body } = await draftWithModelReply(
      'Sure — open Settings \u2014 Team \u2014 and add them – done',
    );
    expect(body).toBe('Sure - open Settings - Team - and add them - done');
  });

  it('a draft repeating a product-help step reports that step (the Dec 10 tracing rule)', async () => {
    const { outcome } = await draftWithModelReply(
      'Open Connectors in the sidebar, pick the connector, sign in and approve.',
    );
    expect(outcome.productHelpSteps).toEqual([
      'Connect a tool: Connectors in the sidebar, pick the connector, sign in and approve.',
    ]);
  });

  it('a draft that repeats no product-help step reports none', async () => {
    const { outcome } = await draftWithModelReply('I will ask the team and write back soon.');
    expect(outcome.productHelpSteps).toEqual([]);
  });

  it('stripDashes leaves plain text alone', () => {
    expect(stripDashes('plain - text')).toBe('plain - text');
    expect(stripDashes('already clean')).toBe('already clean');
  });
});
