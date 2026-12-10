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

/**
 * The Dec 10 production test (todo_G7zCw97E): the sort prompt must scope
 * the reserved hole, so the handoff rule cannot read as "sort every
 * question to the human queue" on a model that takes it literally.
 */
describe('the gateway sort prompt (todo_G7zCw97E, W-29)', () => {
  /** One sort call against a model that answers with the given outcome. */
  async function sortWithModelReply(reply: Record<string, unknown>): Promise<{
    outcome: { pigeonholeId: string; confidence: number; reason?: string };
    prompt: string;
  }> {
    const { fetchImpl, requests } = recordingFetch({
      choices: [{ message: { content: JSON.stringify(reply) } }],
    });
    const ami = createGatewayAmiModel(
      {
        apiKey: 'test-key',
        model: 'test-model',
        pigeonholes: [
          { id: 'hole-how-to', name: 'How-to', description: 'Someone wants to know how.' },
          { id: 'hole-human', name: 'Needs a human', description: 'Contracts, legal questions.' },
        ],
        fetchImpl,
      },
      'development',
    );
    const outcome = await ami.sort({ conversationId: 'cnv-1', text: 'How do I connect Slack?' });
    const requestBody = JSON.parse(must(requests[0], 'recorded request').init.body as string) as {
      messages: { role: string; content: string }[];
    };
    const systemPrompt = must(
      requestBody.messages.find((message) => message.role === 'system'),
      'system message',
    ).content as string;
    return { outcome, prompt: systemPrompt };
  }

  it('the sort prompt scopes the reserved hole and keeps the handoff rule (W-29, A-3)', async () => {
    const { prompt } = await sortWithModelReply({
      pigeonholeId: 'hole-how-to',
      confidence: 95,
      reason: 'It asks how to connect Slack.',
    });
    // A-3: the handoff rule still rides the sort prompt.
    expect(prompt).toContain('Never draft or answer questions about prices');
    // The Dec 10 scope: the rule must not read as a sort instruction.
    expect(prompt).toContain('it does not make every question an escalation');
    expect(prompt).toContain('explicit request for a person');
  });

  it('a model that sorts the how-to question into How-to passes through', async () => {
    const { outcome } = await sortWithModelReply({
      pigeonholeId: 'hole-how-to',
      confidence: 96,
      reason: 'It asks how to connect Slack.',
    });
    expect(outcome).toEqual({
      pigeonholeId: 'hole-how-to',
      confidence: 96,
      reason: 'It asks how to connect Slack.',
    });
  });

  it('a model that routes an escalation to the reserved hole passes through', async () => {
    const { outcome } = await sortWithModelReply({
      pigeonholeId: 'hole-human',
      confidence: 95,
      reason: 'It asks for a person.',
    });
    expect(outcome.pigeonholeId).toBe('hole-human');
  });

  it('an em dash in the sort reason is stripped like the draft text (Q-5)', async () => {
    const { outcome } = await sortWithModelReply({
      pigeonholeId: 'hole-how-to',
      confidence: 97,
      reason: 'It asks how to add a teammate \u2014 a product question',
    });
    expect(outcome.reason).toBe('It asks how to add a teammate - a product question');
  });

  it('a sort naming an unknown pigeonhole still refuses loudly', async () => {
    const { fetchImpl } = recordingFetch({
      choices: [{ message: { content: JSON.stringify({ pigeonholeId: 'nope', confidence: 50 }) } }],
    });
    const ami = createGatewayAmiModel(
      {
        apiKey: 'test-key',
        model: 'test-model',
        pigeonholes: [{ id: 'hole-how-to', name: 'How-to', description: 'questions' }],
        fetchImpl,
      },
      'development',
    );
    await expect(ami.sort({ conversationId: 'cnv-1', text: 'hi' })).rejects.toThrow(
      /unknown pigeonhole/,
    );
  });
});
