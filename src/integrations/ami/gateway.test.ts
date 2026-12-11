/**
 * Pins the gateway draft prompt's grounding (Q-5): the draft the
 * model returns must know the product (how-to questions get the actual
 * steps, not a stalling question) and never carry an em or en dash, even
 * when the model writes one anyway — the deterministic strip guarantees
 * what the prompt rule only asks for.
 */
import { describe, expect, it, vi } from 'vitest';

// The OIDC seam, mocked at its module: the auth tests below pin the order
// (explicit key first, OIDC per request when absent) without a network.
const oidcState = { calls: 0, failure: null as Error | null };
vi.mock('@vercel/oidc', () => ({
  getVercelOidcToken: async () => {
    if (oidcState.failure) throw oidcState.failure;
    return `oidc-token-${oidcState.calls++}`;
  },
}));

import { HANDOFF_RULE_WORDS } from '@/core/shared/handoff';
import {
  createGatewayAmiModel,
  DRAFT_HANDOFF_SCOPE_WORDS,
  DRAFT_HONESTY_WORDS,
  DRAFT_HONESTY_WORDS_VISITOR,
  PRODUCT_HELP_STEPS,
  stripDashes,
  typographicPass,
} from './gateway';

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
async function draftWithModelReply(
  text: string,
  request: {
    openQuestion?: string;
    /** The Dec 10 owner walk: the widget path drafts for a site visitor. */
    audience?: 'customer' | 'site_visitor';
    visitorKnowledge?: string[];
  } = {},
): Promise<{
  body: string;
  prompt: string;
  userContent: string;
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
    ...request,
  });
  const requestBody = JSON.parse(must(requests[0], 'recorded request').init.body as string) as {
    messages: { role: string; content: string }[];
  };
  const systemPrompt = must(
    requestBody.messages.find((message) => message.role === 'system'),
    'system message',
  ).content as string;
  const userContent = must(
    requestBody.messages.find((message) => message.role === 'user'),
    'user message',
  ).content as string;
  return { body: outcome.text, prompt: systemPrompt, userContent, outcome };
}

describe('the gateway draft prompt (Q-5)', () => {
  it('the draft prompt carries the product help and the no-em-dash rule', async () => {
    const { prompt } = await draftWithModelReply('Open Settings > Team and add them.');
    // The how-to grounding rides the prompt.
    expect(prompt).toContain('Add a teammate');
    expect(prompt).toContain('Rename a pigeonhole');
    // AMI-2 (PR #285 retest): the three autonomy levels' definitions ride
    // the prompt in the product's own words (autonomyGuide), so "how do
    // Draft only and Ask first differ" gets the answer, not a confession.
    expect(prompt).toContain('Draft only: Ami writes a draft and waits for a person to send it.');
    expect(prompt).toContain('Ask first: Ami sends after one tap of approval.');
    expect(prompt).toContain('Send: Ami replies on its own and logs what it did.');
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

  it('when asked how the levels differ, a draft explaining Draft only and Ask first traces to the autonomy steps', async () => {
    // The emulated answer: the model was given the levels' definitions, so
    // its draft explains both in the product's own words — and the tracing
    // rule records each step the words repeat.
    const { outcome } = await draftWithModelReply(
      'Draft only: Ami writes a draft and waits for a person to send it. ' +
        'Ask first: Ami sends after one tap of approval.',
    );
    expect(outcome.productHelpSteps).toEqual([
      'Draft only: Ami writes a draft and waits for a person to send it.',
      'Ask first: Ami sends after one tap of approval.',
    ]);
  });

  it('a visitor asking how to sign up gets the sign-up step in the prompt, and the answer traces to it (NA-1)', async () => {
    const { prompt, outcome } = await draftWithModelReply(
      'Press Start free on the Pigeon website, then enter your email and press Send link.',
    );
    expect(prompt).toContain('Sign up for Pigeon: on the Pigeon website press Start free');
    expect(outcome.productHelpSteps).toEqual([
      'Sign up for Pigeon: on the Pigeon website press Start free, then on Sign in to Pigeon enter your email and press Send link, or choose Continue with Google; your first sign-in creates your workspace.',
    ]);
  });

  it('a thread with an open question names it as the assignment and keeps the transcript as context', async () => {
    const { userContent } = await draftWithModelReply('How do I rename a pigeonhole?', {
      openQuestion: 'How do I rename a pigeonhole?',
    });
    expect(userContent).toContain('Thread so far: How do I add a teammate?');
    expect(userContent).toContain(
      "Reply only to the customer's latest unanswered message: How do I rename a pigeonhole?",
    );
    expect(userContent).toContain('No connector facts.');
  });

  it('without an open question the draft request reads as a single message', async () => {
    const { userContent } = await draftWithModelReply('Open Settings > Team and add them.');
    expect(userContent).toContain('Message: How do I add a teammate?');
    expect(userContent).not.toContain('Thread so far');
  });

  it('stripDashes leaves plain text alone', () => {
    expect(stripDashes('plain - text')).toBe('plain - text');
    expect(stripDashes('already clean')).toBe('already clean');
  });
});

/**
 * The Dec 10 owner retest: the W-29 rule sentence rendered
 * with an em dash (Q-5), and a Draft-only draft once said "let me check with
 * the team and get back to you" — a follow-up no chip, reminder or
 * assignment tracks, sent under the approving person's name. Both pins hold
 * the words exactly: changing either is a deliberate, reviewed diff.
 */
describe('the handoff rule and drafting honesty words', () => {
  it('the handoff rule sentence is the owner-directed copy, word for word (snapshot)', () => {
    expect(HANDOFF_RULE_WORDS).toBe(
      'Never draft or answer questions about prices, contracts, or legal matters. ' +
        'Hand those to a person.',
    );
  });

  it('the draft prompt carries the drafting honesty rule, word for word (snapshot)', async () => {
    const { prompt } = await draftWithModelReply('Open Settings > Team and add them.');
    expect(prompt).toContain(DRAFT_HONESTY_WORDS);
  });

  it('the example copy uses the product’s natural contractions (the Dec 10 owner walk)', () => {
    // MINOR (the Dec 10 owner walk): "I do not know" reads stiff next to
    // the rest of the product's voice. The example drives the replies, so
    // the contraction rides here; Q-10 keeps it curly.
    expect(DRAFT_HONESTY_WORDS).toContain('I don’t know this one');
    expect(DRAFT_HONESTY_WORDS).not.toContain('I do not know');
  });

  it('the new copy is Q-5 clean: no em or en dashes, no straight apostrophes', () => {
    const words = `${HANDOFF_RULE_WORDS}\n${DRAFT_HONESTY_WORDS}\n${DRAFT_HONESTY_WORDS_VISITOR}`;
    expect(words).not.toMatch(/[\u2013\u2014]/);
    expect(words).not.toContain("'");
  });

  it('the drafting honesty rule governs drafts only: the sort prompt carries the handoff rule without it', async () => {
    // The honesty rule is about what a draft may say; sorting decides where
    // a message goes. The sort prompt keeps the handoff rule, not this one.
    const { fetchImpl, requests } = recordingFetch({
      choices: [
        { message: { content: JSON.stringify({ pigeonholeId: 'hole-1', confidence: 90 }) } },
      ],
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
    await ami.sort({ conversationId: 'cnv-1', text: 'How much does this cost?' });
    const requestBody = JSON.parse(must(requests[0], 'recorded request').init.body as string) as {
      messages: { role: string; content: string }[];
    };
    const systemPrompt = must(
      requestBody.messages.find((message) => message.role === 'system'),
      'system message',
    ).content as string;
    expect(systemPrompt).toContain('Never draft or answer questions about prices');
    expect(systemPrompt).not.toContain('Never promise a future follow-up');
  });
});

/**
 * The draft-side W-29 scoping carve-out (SR-2): the live-fact
 * billing fix. The bare handoff rule deferred every billing question even
 * with the customer's own charges, subscriptions and invoices in the Facts;
 * this pin holds the carve-out sentence word for word, proves it rides the
 * draft prompt in BOTH framings from the one shared constant (no drift),
 * seated between the rule and the honesty words so the model reads the
 * scope before the deferral template, and keeps the copy Q-5/Q-10 clean
 * like its neighbors.
 */
describe('the draft handoff scope words (SR-2, the live-fact billing carve-out)', () => {
  it('the carve-out sentence is the scoped copy, word for word (snapshot)', () => {
    expect(DRAFT_HANDOFF_SCOPE_WORDS).toBe(
      'That rule decides where a person must answer; it does not make every question an ' +
        'escalation. A billing question the provided Facts answer, such as one about the ' +
        'customer’s own charges, subscriptions, or invoices, is not a question about prices: ' +
        'answer it from those facts. The rule reserves Pigeon’s own pricing, contracts, and ' +
        'legal negotiation for a person, and it keeps that reserve over any house rule: no ' +
        'house rule makes a question the Facts answer into a reserved one.',
    );
  });

  it('the carve-out rides the draft prompt in both framings, from the one shared constant', async () => {
    const teammate = await draftWithModelReply('What was this $100 charge for?');
    const visitor = await draftWithModelReply('what was this $100 charge for', {
      audience: 'site_visitor',
    });
    // One constant in the prompt's common section: the two paths cannot drift.
    expect(teammate.prompt).toContain(DRAFT_HANDOFF_SCOPE_WORDS);
    expect(visitor.prompt).toContain(DRAFT_HANDOFF_SCOPE_WORDS);
  });

  it('the carve-out sits between the handoff rule and the honesty words', async () => {
    const { prompt } = await draftWithModelReply('What was this $100 charge for?');
    const rule = prompt.indexOf(HANDOFF_RULE_WORDS);
    const scope = prompt.indexOf(DRAFT_HANDOFF_SCOPE_WORDS);
    const honesty = prompt.indexOf(DRAFT_HONESTY_WORDS);
    expect(rule).toBeGreaterThanOrEqual(0);
    expect(scope).toBeGreaterThan(rule);
    expect(honesty).toBeGreaterThan(scope);
  });

  it('the carve-out names the house-rule boundary a blanket-deferral rule would cross', () => {
    expect(DRAFT_HANDOFF_SCOPE_WORDS).toContain(
      'no house rule makes a question the Facts answer into a reserved one',
    );
  });

  it('the carve-out copy is Q-5/Q-10 clean: no dashes, no straight apostrophes', () => {
    const words = `${HANDOFF_RULE_WORDS}\n${DRAFT_HANDOFF_SCOPE_WORDS}\n${DRAFT_HONESTY_WORDS}\n${DRAFT_HONESTY_WORDS_VISITOR}`;
    expect(words).not.toMatch(/[\u2013\u2014]/);
    expect(words).not.toContain("'");
  });
});

/**
 * The Dec 10 owner report: the honesty rule once
 * offered the model a second branch, "or hand the question to a person",
 * and the model took it, writing "I am handing that question to a person"
 * into a Draft-only draft that triggers no handoff (the thread stays in
 * How-to; the send happens in a person's name). The draft also opened with
 * the "Honest answer:" label. The pins: the rule licenses no handoff claim,
 * it offers a person instead of promising one, the opener ban rides the
 * prompt, and the deterministic pass strips the opener even when the model
 * writes it anyway.
 */
describe('the drafting honesty rule and the honesty opener', () => {
  it('the honesty rule is the fix copy, word for word (snapshot)', () => {
    expect(DRAFT_HONESTY_WORDS).toBe(
      // the Dec 10 owner walk (MINOR): the example copy
      // contracts where the product's voice does — "I don't know this one",
      // Q-10 curly. Every D-1 guarantee below is unchanged.
      'When you don’t know the answer, say so plainly in one line and offer a person instead, ' +
        'for example: I don’t know this one; a person on the team can help. Do not claim an ' +
        'action nobody takes: never write that you are handing the question to a person, passing ' +
        'it along, or escalating it, and never promise to follow up, to check with the team, or ' +
        'to get back to anyone later. A person sends this draft under their own name, and nothing ' +
        'tracks a promise written into it: saying that a person can help is honest, saying that ' +
        'you are handing it to one is not. Begin the draft with the reply itself, never with a ' +
        'label such as Honest answer:.',
    );
  });

  it('the rule licenses no handoff claim: it bans the handing-off sentence outright', () => {
    expect(DRAFT_HONESTY_WORDS).not.toContain('or hand the question to a person');
    expect(DRAFT_HONESTY_WORDS).toContain(
      'never write that you are handing the question to a person',
    );
  });

  it('the rule offers a person instead of promising an action', () => {
    expect(DRAFT_HONESTY_WORDS).toContain('a person on the team can help');
  });

  it('a leading "Honest answer:" label is stripped from the draft body', async () => {
    const { body } = await draftWithModelReply(
      'Honest answer: I do not know this one; a person on the team can help.',
    );
    expect(body).toBe('I do not know this one; a person on the team can help.');
  });

  it('the opener ban rides the draft prompt', async () => {
    const { prompt } = await draftWithModelReply('I do not know this one; a person can help.');
    expect(prompt).toContain('never with a label such as Honest answer:');
  });
});

/**
 * The site-visitor draft (the Dec 10 owner walk of PR
 * #337's fix): the widget answers a visitor on the product's public site,
 * and three findings share that answering path. NA-1: the hosted sign-up
 * answer rides as knowledge the caller passes (its scope is the caller's
 * honesty, never the model's). NA-4: the visitor framing overrides the
 * member how-to. NA-2: the no-answer example names the visitor's next
 * step, the widget's Talk control. MINOR: the copy contracts where the
 * product's voice does.
 */
describe('the site-visitor draft (the Dec 10 owner walk)', () => {
  it('a sign-up question gets the hosted sign-up fact, answerable directly (NA-1)', async () => {
    const { prompt } = await draftWithModelReply('hi how do i sign up', {
      audience: 'site_visitor',
      visitorKnowledge: [
        'Signing up: Pigeon is the hosted product. To use it, open ' +
          'https://trypigeon.app/sign-in and sign in or create an account.',
      ],
    });
    expect(prompt).toContain('https://trypigeon.app/sign-in');
    expect(prompt).toContain('Facts about this site you may answer from directly:');
  });

  it('no knowledge passed, no sign-in address in the prompt (the self-hoster scope is the caller’s)', async () => {
    const { prompt } = await draftWithModelReply('hi how do i sign up', {
      audience: 'site_visitor',
    });
    expect(prompt).not.toContain('trypigeon.app');
  });

  it('the visitor framing rides the widget draft and only it (NA-4)', async () => {
    const visitor = await draftWithModelReply("what's a pigeonhole", {
      audience: 'site_visitor',
    });
    expect(visitor.prompt).toContain(
      'answering a visitor on the product’s public site, not a signed-in teammate',
    );
    expect(visitor.prompt).toContain('a person on the team can help with their account');
    expect(visitor.prompt).toContain('contractions are welcome');
    const email = await draftWithModelReply('Can I snooze a conversation?');
    expect(email.prompt).not.toContain('not a signed-in teammate');
  });

  it('the visitor no-answer example names the visitor’s next step: the Talk control (NA-2)', () => {
    expect(DRAFT_HONESTY_WORDS_VISITOR).toContain('one tap away');
    expect(DRAFT_HONESTY_WORDS_VISITOR).toContain('Talk to a person');
  });

  it('the visitor honesty words keep every D-1 guarantee (no false handoff, no opener)', () => {
    expect(DRAFT_HONESTY_WORDS_VISITOR).not.toContain('or hand the question to a person');
    expect(DRAFT_HONESTY_WORDS_VISITOR).toContain(
      'never write that you are handing the question to a person',
    );
    expect(DRAFT_HONESTY_WORDS_VISITOR).toContain('never with a label such as Honest answer:');
  });
});

/**
 * The typographic pass (Q-10): the owner's Dec 10 retest
 * found Ami's model-generated prose still setting straight apostrophes
 * ("I don't have specific details...") while the template copy already
 * curls (PR #279). The pass next to stripDashes guarantees the match;
 * code, addresses and URLs pass through byte-identical, and a second run
 * changes nothing.
 */
describe('typographicPass (Q-10)', () => {
  it('a draft body a model wrote with straight apostrophes comes out curly', async () => {
    const { body } = await draftWithModelReply(
      "I don't have specific details about your account, but I'm happy to help.",
    );
    expect(body).toBe('I don’t have specific details about your account, but I’m happy to help.');
  });

  it('prose conversion covers contractions, possessives and quote pairs', () => {
    expect(typographicPass("you're right, and Nell's card was refunded twice")).toBe(
      'you’re right, and Nell’s card was refunded twice',
    );
    expect(typographicPass("the trailing plural s (teams') stays a closer too")).toBe(
      'the trailing plural s (teams’) stays a closer too',
    );
    expect(typographicPass("a word opener like 'tis curls the other way")).toBe(
      'a word opener like ‘tis curls the other way',
    );
    expect(typographicPass('She said "run the retry" and left.')).toBe(
      'She said “run the retry” and left.',
    );
    // A quote whose side is unclear is not clearly quotational: untouched.
    expect(typographicPass("the ' in the middle of it all")).toBe("the ' in the middle of it all");
    expect(typographicPass('a " ambiguous quote stays')).toBe('a " ambiguous quote stays');
  });

  it('a fenced code block passes through byte-identical while the prose around it curls', () => {
    const codeBody = `curl -d '{"email": "a@b.co"}' https://api.example.com/v1\nit's code, don't curl it`;
    const out = typographicPass([`Here's how:`, '```', codeBody, '```', "That's all."].join('\n'));
    // The prose lines curl; the fenced body is byte-identical.
    expect(out).toBe(['Here’s how:', '```', codeBody, '```', 'That’s all.'].join('\n'));
  });

  it('an inline code span passes through byte-identical', () => {
    const inline = "Run `npm install --save-dev 'pkg'` first, then `pnpm it's-fine` works.";
    expect(typographicPass(inline)).toBe(inline);
  });

  it('email addresses and URLs pass through byte-identical while surrounding prose curls', () => {
    // The address keeps its straight apostrophe; the prose apostrophes curl.
    expect(typographicPass("Write to o'neil.billing@birdseed.example if it doesn't clear.")).toBe(
      "Write to o'neil.billing@birdseed.example if it doesn’t clear.",
    );
    expect(typographicPass('See https://example.com/docs?page="setup"&q=it\'s for details.')).toBe(
      'See https://example.com/docs?page="setup"&q=it\'s for details.',
    );
    expect(typographicPass('Open https://example.com/a"b now.')).toBe(
      'Open https://example.com/a"b now.',
    );
  });

  it('quotes glued to a URL or an address stay straight with it', () => {
    // The URL segment runs to the closing quote, so the href shape
    // href="https://x.co" survives whole rather than curling mid-attribute.
    const href = 'href="https://example.com/a?b=1"';
    expect(typographicPass(href)).toBe(href);
    const angled = '<support@birdseed.example>';
    expect(typographicPass(angled)).toBe(angled);
  });

  it('is idempotent: a second run changes nothing', () => {
    const once = typographicPass(
      'I don\'t have specifics. She said "try again"; `pnpm test` didn\'t either.',
    );
    expect(typographicPass(once)).toBe(once);
    // Curly input already in the house voice: unchanged.
    const curly = 'Ami’s already curly text with “quotes” stays.';
    expect(typographicPass(curly)).toBe(curly);
  });

  it('an end-to-end draft: the body renders curly while its embedded code stays straight', async () => {
    const { body } = await draftWithModelReply(
      [
        "It looks like the retry didn't go through on our side.",
        '',
        'Run this to confirm the charge status:',
        '',
        '```',
        'stripe charges list --limit 5',
        '```',
        '',
        "If it's still missing, write to billing@birdseed.example and we'll refund it.",
      ].join('\n'),
    );
    expect(body).toContain('didn’t'); // prose curled
    expect(body).toContain('we’ll');
    expect(body).toContain('```'); // the fence survives intact
    expect(body).toContain('stripe charges list --limit 5'); // code untouched
    expect(body).toContain('billing@birdseed.example'); // address untouched
    expect(body).not.toContain("'");
  });
});

/**
 * The AF-1 audit (the Dec 10 retest): every entry names the app's real
 * labels and topics. The old move step said "use Transfer" — a button the
 * app does not have (it is Move) — and there was no Snooze answer at all,
 * so a snooze question got a moving answer in Ami's mouth. The snapshot
 * pins the audited list word for word: changing an entry is a deliberate,
 * reviewed diff, not a drive-by.
 */
describe('the product-help audit (AF-1)', () => {
  it('the entries are the audited list, word for word (snapshot)', () => {
    expect(PRODUCT_HELP_STEPS.map(({ step }) => step)).toEqual([
      'Add a teammate: the Team page, enter their email, send the invite.',
      'Rename a pigeonhole: Sidebar, choose Edit, open the pigeonhole, change its Name, save.',
      'Pause or resume Ami: the Ami screen, the Pause Ami button; Paused Ami still sorts but never drafts or sends.',
      'Snooze a conversation: open it, use Snooze, pick when it should come back.',
      'Move a conversation: open it, use Move, pick the destination pigeonhole.',
      'Connect a tool: Connectors in the sidebar, pick the connector, sign in and approve.',
      'Draft only: Ami writes a draft and waits for a person to send it.',
      'Ask first: Ami sends after one tap of approval.',
      'Send: Ami replies on its own and logs what it did.',
      'Sign up for Pigeon: on the Pigeon website press Start free, then on Sign in to Pigeon enter your email and press Send link, or choose Continue with Google; your first sign-in creates your workspace.',
    ]);
  });

  it('no entry names a control the app does not have, and Snooze is answered', () => {
    const words = PRODUCT_HELP_STEPS.map(({ step }) => step)
      .join(' ')
      .toLowerCase();
    expect(words).not.toContain('transfer');
    expect(words).toContain('use snooze');
    expect(words).toContain('use move');
    expect(words).not.toContain('settings > team');
  });

  it('every marker is a lowercase fragment of its own step, unique across entries', () => {
    const markers = PRODUCT_HELP_STEPS.map(({ marker }) => marker);
    for (const { step, marker } of PRODUCT_HELP_STEPS) {
      expect(step.toLowerCase()).toContain(marker);
    }
    expect(new Set(markers).size).toBe(markers.length);
  });
});

/**
 * The Dec 10 production test: the sort prompt must scope
 * the reserved hole, so the handoff rule cannot read as "sort every
 * question to the human queue" on a model that takes it literally.
 */
describe('gateway auth (D-07)', () => {
  it('sends the explicit AI_GATEWAY_API_KEY when one is given, and never calls OIDC', async () => {
    const { fetchImpl, requests } = recordingFetch({
      choices: [{ message: { content: JSON.stringify({ text: 'plain reply' }) } }],
    });
    const ami = createGatewayAmiModel(
      { apiKey: 'explicit-key', model: 'test-model', pigeonholes: [], fetchImpl },
      'development',
    );
    await ami.draft({ conversationId: 'cnv-1', text: 'hello', context: [] });
    const headers = new Headers(must(requests[0], 'recorded request').init.headers);
    expect(headers.get('authorization')).toBe('Bearer explicit-key');
    expect(oidcState.calls).toBe(0);
  });

  it('falls back to a Vercel OIDC token per request when no API key is given (D-07)', async () => {
    const { fetchImpl, requests } = recordingFetch({
      choices: [{ message: { content: JSON.stringify({ text: 'plain reply' }) } }],
    });
    const ami = createGatewayAmiModel(
      { model: 'test-model', pigeonholes: [], fetchImpl },
      'development',
    );
    await ami.draft({ conversationId: 'cnv-1', text: 'hello', context: [] });
    await ami.draft({ conversationId: 'cnv-2', text: 'hello again', context: [] });
    // Per request, not cached at module scope: tokens rotate within the hour.
    expect(oidcState.calls).toBe(2);
    expect(new Headers(must(requests[0], 'first request').init.headers).get('authorization')).toBe(
      'Bearer oidc-token-0',
    );
    expect(new Headers(must(requests[1], 'second request').init.headers).get('authorization')).toBe(
      'Bearer oidc-token-1',
    );
  });

  it('refuses loudly when neither a key nor an OIDC token is available (never a silent send)', async () => {
    const { fetchImpl, requests } = recordingFetch({
      choices: [{ message: { content: JSON.stringify({ text: 'plain reply' }) } }],
    });
    const ami = createGatewayAmiModel(
      { model: 'test-model', pigeonholes: [], fetchImpl },
      'development',
    );
    oidcState.failure = new Error('no OIDC token in this environment');
    try {
      await expect(
        ami.draft({ conversationId: 'cnv-1', text: 'hello', context: [] }),
      ).rejects.toThrow(/gateway credentials/);
    } finally {
      oidcState.failure = null;
    }
    expect(requests).toEqual([]);
  });

  it('applies the documented default model when none is configured (AI_GATEWAY_MODEL stays the only AI setting)', async () => {
    const { fetchImpl, requests } = recordingFetch({
      choices: [{ message: { content: JSON.stringify({ text: 'plain reply' }) } }],
    });
    const ami = createGatewayAmiModel(
      { apiKey: 'explicit-key', model: undefined, pigeonholes: [], fetchImpl },
      'development',
    );
    await ami.draft({ conversationId: 'cnv-1', text: 'hello', context: [] });
    const body = JSON.parse(must(requests[0], 'recorded request').init.body as string) as {
      model: string;
    };
    expect(body.model).toBe('openai/gpt-4.1-mini');
  });
});

describe('the gateway sort prompt (W-29)', () => {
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

describe('the redaction pass in front of the gateway (issue #333)', () => {
  const SECRET = 'sk-ant-api03-4f8a2b6c9d1e7f3a5b8c2d6e9f1a4b7c2d8e5f3a';

  /** One sort call whose request body is returned for inspection. */
  async function sortCapturingBody(readingMode?: 'redact' | 'full'): Promise<{
    messages: { role: string; content: string }[];
  }> {
    const { fetchImpl, requests } = recordingFetch({
      choices: [
        { message: { content: JSON.stringify({ pigeonholeId: 'hole-how-to', confidence: 90 }) } },
      ],
    });
    const ami = createGatewayAmiModel(
      {
        apiKey: 'test-key',
        model: 'test-model',
        pigeonholes: [{ id: 'hole-how-to', name: 'How-to', description: 'questions' }],
        ...(readingMode ? { readingMode } : {}),
        fetchImpl,
      },
      'development',
    );
    await ami.sort({
      conversationId: 'cnv-1',
      text: `my api key is ${SECRET}, card 4111 1111 1111 1111`,
    });
    return JSON.parse(must(requests[0], 'recorded request').init.body as string) as {
      messages: { role: string; content: string }[];
    };
  }

  it('the default redacts the customer text the request carries', async () => {
    const { messages } = await sortCapturingBody();
    const userContent = must(
      messages.find((message) => message.role === 'user'),
      'user message',
    ).content as string;
    expect(userContent).toContain('[API key removed]');
    expect(userContent).toContain('[Card number removed]');
    expect(userContent).not.toContain(SECRET);
    expect(userContent).not.toContain('4111');
  });

  it('redaction is on with no setting at all, for sorts and drafts alike', async () => {
    const noSetting = await sortCapturingBody();
    expect(JSON.stringify(noSetting.messages)).not.toContain(SECRET);
    // One draft call with no readingMode set: the user message the
    // request carries must arrive redacted like the sort's.
    const { fetchImpl, requests } = recordingFetch({
      choices: [{ message: { content: JSON.stringify({ text: 'ok' }) } }],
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
    await ami.draft({ conversationId: 'cnv-1', text: `token: ${SECRET}`, context: [] });
    const requestBody = JSON.parse(must(requests[0], 'recorded request').init.body as string) as {
      messages: { role: string; content: string }[];
    };
    const userContent = must(
      requestBody.messages.find((message) => message.role === 'user'),
      'user message',
    ).content as string;
    expect(userContent).not.toContain(SECRET);
    expect(userContent).toContain('[API key removed]');
  });

  it("the workspace's 'full' choice sends the words as written", async () => {
    const { messages } = await sortCapturingBody('full');
    const userContent = must(
      messages.find((message) => message.role === 'user'),
      'user message',
    ).content as string;
    expect(userContent).toContain(SECRET);
    expect(userContent).toContain('4111 1111 1111 1111');
  });
});
