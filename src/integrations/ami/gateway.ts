/**
 * The real Ami adapter (decision 0005): model calls through the Vercel AI
 * Gateway, an OpenAI-compatible chat endpoint. The model identity is a config
 * value; the adapter only knows how to ask it to classify and draft. fetch is
 * injected so tests run offline.
 */
import { AdapterNotImplementedError } from '../errors';
import { fetchWithDeadline } from '../deadline';
import { getVercelOidcToken } from '@vercel/oidc';
import { HANDOFF_RULE_WORDS } from '@/core/shared/handoff';
import { DEFAULT_GATEWAY_MODEL } from '@/core/shared/gateway-model';
import { redactSensitiveText } from './redact';
import type { AdapterMode } from '../modes';
import type {
  AmiModel,
  AmiReadingMode,
  DraftRequest,
  DraftOutcome,
  LookupRequest,
  CustomerFact,
  SortRequest,
  SortOutcome,
} from './types';

export interface GatewayAmiOptions {
  /**
   * The AI Gateway key (AI_GATEWAY_API_KEY). Optional (D-07):
   * unset, every request falls back to the deployment's Vercel OIDC token,
   * fetched per request — tokens rotate within the hour, so the token is
   * never cached at module scope. A self-host running off Vercel (the OIDC
   * token exists only on Vercel) must set the key.
   */
  apiKey?: string;
  /**
   * Model id from the gateway's catalog. Optional (D-07):
   * DEFAULT_GATEWAY_MODEL covers it, so AI_GATEWAY_MODEL stays the only AI
   * setting a self-hoster may need to think about — and even that one has a
   * default.
   */
  model?: string;
  /** The workspace's pigeonholes, so a sort can answer with a real id. */
  pigeonholes: { id: string; name: string; description: string }[];
  /**
   * What the workspace lets Ami read (issue #333): 'redact' (the default)
   * runs the redaction pass over every message content before the request
   * leaves; 'full' sends the words as written. The choke point is here,
   * in the one function every gateway call crosses, so no call path can
   * forget the pass.
   */
  readingMode?: AmiReadingMode;
  fetchImpl?: typeof fetch;
}

const GATEWAY_CHAT_URL = 'https://ai-gateway.vercel.sh/v1/chat/completions';

/**
 * The model id used when AI_GATEWAY_MODEL is unset (D-07). A chat
 * model from the gateway's catalog, read from https://ai-gateway.vercel.sh/v1/models
 * in December 2026; the hosted deployment pins its own id explicitly.
 * Owned by gateway-model.ts, which maps ids to the site's public names.
 */

/**
 * The gateway call deadline (the /onboarding 504, T7, 2026-12-08): a hung
 * model call used to hold the caller open until the function was killed.
 * Every gateway request now races this budget; a timed-out call rejects
 * like any other failure.
 */
const GATEWAY_TIMEOUT_MS = 10_000;

/**
 * The product context every draft reads. A visitor asking "how do I
 * add a teammate" used to get a stalling question, because the model had
 * no idea what the product can do. These are the steps the product itself
 * gives (the docs' own answers), so the model can answer instead of ask.
 * Notion lookups are deliberately out (the audit's note) — this constant
 * is the grounding, not a lookup.
 *
 * Each step carries a distinctive fragment (the words only that step
 * says): when a draft's text contains one, the draft drew on that step,
 * and the answer pipeline records it as a fact (source "Pigeon docs") —
 * the owner's Dec 10 tracing rule for PR #249's hard-coded copy. The
 * fragment is checked case-insensitively against the dash-stripped draft.
 *
 * AF-1 (Dec 10 retest): every entry is worded from the app's real labels
 * and topics, audited screen by screen — the old move step said "use
 * Transfer" (a button the app does not have; it is Move) and sat where a
 * Snooze answer belonged. The list has two sources: the six AF-1
 * audited entries, then the three AMI-2 autonomy entries (Draft only,
 * Ask first, Send) added by PR #294 so autonomy questions get the
 * product's own words, then NA-1's sign-up entry for site visitors.
 * gateway.test.ts's snapshot pins all ten word for word; changing an
 * entry is a deliberate, reviewed diff.
 */
export const PRODUCT_HELP_STEPS: Array<{ step: string; marker: string }> = [
  {
    step: 'Add a teammate: the Team page, enter their email, send the invite.',
    marker: 'the team page',
  },
  {
    step: 'Rename a pigeonhole: Sidebar, choose Edit, open the pigeonhole, change its Name, save.',
    marker: 'choose edit',
  },
  {
    step: 'Pause or resume Ami: the Ami screen, the Pause Ami button; Paused Ami still sorts but never drafts or sends.',
    marker: 'the pause ami button',
  },
  {
    step: 'Snooze a conversation: open it, use Snooze, pick when it should come back.',
    marker: 'use snooze',
  },
  {
    step: 'Move a conversation: open it, use Move, pick the destination pigeonhole.',
    marker: 'use move',
  },
  {
    step: 'Connect a tool: Connectors in the sidebar, pick the connector, sign in and approve.',
    marker: 'connectors in the sidebar',
  },
  {
    // AMI-2 (PR #285 retest): the levels' definitions, the product's own
    // words (autonomyGuide in core/ami/settings.ts), so "how do Draft only
    // and Ask first differ" gets the answer instead of a confession the
    // model does not know. Hard-coded beside the other steps: core/ami
    // imports data-access, so integrations cannot import the guide.
    step: 'Draft only: Ami writes a draft and waits for a person to send it.',
    marker: 'waits for a person to send',
  },
  {
    step: 'Ask first: Ami sends after one tap of approval.',
    marker: 'one tap of approval',
  },
  {
    step: 'Send: Ami replies on its own and logs what it did.',
    marker: 'replies on its own and logs what it did',
  },
  {
    // NA-1 (Dec 10 site test): "how do I sign up", asked on the public
    // site, got "I do not know this one", the likeliest first question a
    // visitor has. The labels are the site's and the sign-in screen's own
    // (P-6, W-1, W-4, W-5): Start free, Send link, Continue with Google.
    step: 'Sign up for Pigeon: on the Pigeon website press Start free, then on Sign in to Pigeon enter your email and press Send link, or choose Continue with Google; your first sign-in creates your workspace.',
    marker: 'press start free',
  },
];

/** The prompt paragraph: the steps as the model reads them. */
const PRODUCT_HELP_WORDS = [
  // "steps" (the Dec 10 owner walk): a model once echoed the old
  // label's "product how-to" back as a refusal category ("product how
  // tos"); a noun it cannot turn into a scope it refuses helps.
  'Product how-to steps you may answer from directly:',
  ...PRODUCT_HELP_STEPS.map(({ step }) => `- ${step}`),
].join('\n');

/**
 * Which product-help steps a draft drew on (the Dec 10 tracing rule):
 * each step whose distinctive fragment the dash-stripped draft repeats.
 * The draft outcome reports them; gateway.test.ts pins the detection.
 */
function usedProductHelpSteps(draftText: string): string[] {
  const normalized = stripDashes(draftText).toLowerCase();
  return PRODUCT_HELP_STEPS.filter(({ marker }) => normalized.includes(marker)).map(
    ({ step }) => step,
  );
}

/**
 * Q-5: the house voice never uses em or en dashes — a person writes the
 * words with plain punctuation. The prompt rule asks the model; the
 * deterministic strip below catches the draft that ignores it.
 */
const NO_DASH_RULE_WORDS =
  'Never use em dashes or en dashes in the reply. Write plain sentences with commas, ' +
  'colons or periods instead.';

/** The Q-5 backstop: every em or en dash becomes a plain hyphen. */
export function stripDashes(text: string): string {
  return text.replace(/\u2013|\u2014/g, '-');
}

/**
 * The drafting honesty rule (the Dec 10 retest): on a
 * Draft-only thread a draft once said "let me check with the team and get
 * back to you". A person approves and sends that draft under their own
 * name, and nothing tracks a promise written into it — no chip, no
 * reminder, no assignment. The tracked-promise machinery (the holding
 * line's "a person will follow up" and its "Promised a reply today" chip)
 * is for Ami's own holding replies, not drafts, and stays untouched. The
 * rule rides the draft prompt only: sorting decides where a message goes,
 * and the rule says nothing about that. gateway.test.ts pins the words.
 *
 * Bug D-1 (the Dec 10 owner report): the rule's old second
 * branch, "or hand the question to a person", read as a license to claim
 * a handoff, and the model wrote "I am handing that question to a person"
 * into a draft whose pipeline triggers no handoff (a Draft-only how-to
 * thread stays in How-to; only the visitor-chat send path hands off).
 * The rule now offers a person instead of promising one — "a person on
 * the team can help" — and bans every claim of an action nobody takes,
 * including the "Honest answer:" opener the same draft once carried
 * (stripped deterministically by stripHonestyOpener below).
 *
 * MINOR (the Dec 10 owner walk): the example copy contracts where
 * the product's voice does — "I don't know this one", Q-10 curly — the
 * words the model mimics when it says it does not know. Every D-1
 * guarantee is unchanged.
 */
export const DRAFT_HONESTY_WORDS =
  'When you don’t know the answer, say so plainly in one line and offer a person instead, ' +
  'for example: I don’t know this one; a person on the team can help. Do not claim an ' +
  'action nobody takes: never write that you are handing the question to a person, passing ' +
  'it along, or escalating it, and never promise to follow up, to check with the team, or ' +
  'to get back to anyone later. A person sends this draft under their own name, and nothing ' +
  'tracks a promise written into it: saying that a person can help is honest, saying that ' +
  'you are handing it to one is not. Begin the draft with the reply itself, never with a ' +
  'label such as Honest answer:.';

/**
 * The visitor framing (NA-4, the Dec 10 owner walk): on the
 * site widget Ami answered "what's a pigeonhole" with rename steps from
 * the sidebar and "can you snooze THIS convo" with the in-app Snooze
 * click-path — member answers to a visitor who was never signed in. The
 * paragraph rides the draft prompt only when the caller says the audience
 * is a site visitor: Ami answers as the product's support for visitors
 * (what the product is and does), scopes the member how-to above to the
 * signed-in app, and points member-only questions at the team.
 */
const VISITOR_WORDS =
  'You are answering a visitor on the product’s public site, not a signed-in teammate. ' +
  'Answer as the product’s support for visitors: explain what the product is and what it does. ' +
  'The how-to steps above are written for the signed-in app; a member-only action (snoozing or ' +
  'renaming conversations, changing pigeonhole settings) is nothing a visitor can do, so for ' +
  'those say a person on the team can help with their account. Write like a helpful person: ' +
  'contractions are welcome.';

/**
 * The widget's honesty rule (NA-2, the Dec 10 owner walk):
 * the email rule's offer, "a person on the team can help", left the
 * widget visitor holding nothing — the thread stayed in How-to as "Ami
 * drafted", nobody was assigned, and the visitor was not told how to
 * reach anyone. The widget's example gives the visitor their next step:
 * the prototype's own words ("A person is one tap away") and the Talk
 * control's exact label, which stays visible while Ami holds the thread.
 * The alternative — surfacing the thread in Needs you — is the draft
 * lifecycle's, owned elsewhere; the reply pointing at a control the
 * visitor can already see needs no lifecycle change and works at every
 * autonomy level. Every D-1 guarantee rides unchanged.
 */
export const DRAFT_HONESTY_WORDS_VISITOR =
  'When you don’t know the answer, say so plainly and name the visitor’s next step: the Talk ' +
  'to a person control below, where a person on the team will answer them. For example: ' +
  'I don’t know this one, but a person is one tap away: tap Talk to a person ' +
  'below and someone on the team will answer you right here. Do not claim an ' +
  'action nobody takes: never write that you are handing the question to a person, passing ' +
  'it along, or escalating it, and never promise to follow up, to check with the team, or ' +
  'to get back to anyone later. A person sends this draft under their own name, and nothing ' +
  'tracks a promise written into it: saying that a person can help is honest, saying that ' +
  'you are handing it to one is not. Begin the draft with the reply itself, never with a ' +
  'label such as Honest answer:.';

/**
 * The visitor knowledge paragraph (NA-1, the Dec 10 owner walk): the facts the
 * widget path passes ride the prompt as facts the draft may answer from
 * directly, like the connector facts. The caller owns their scope — the
 * gateway quotes what it is given and nothing more, so an empty list
 * leaves no hosted fact anywhere in the prompt.
 */
function visitorKnowledgeWords(facts: string[]): string {
  const lines = facts
    .map((fact) => fact.trim())
    .filter((fact) => fact !== '')
    .map((fact) => `- ${fact}`);
  if (lines.length === 0) {
    return '';
  }
  return `Facts about this site you may answer from directly:\n${lines.join('\n')}\n`;
}

/**
 * The draft-side W-29 scoping carve-out (SR-2, the live-fact billing fix): the bare handoff
 * rule read "questions about prices" as covering the customer's own billing
 * facts, so the model deferred every billing question to a person even with
 * the live Stripe snapshot sitting in its Facts (checker v2's probe: 15 live
 * facts, no draft ever cited one). The sort prompt fixed the same shape of
 * over-refusal with a scoping line; this is the draft prompt's twin. One
 * shared constant, inserted in the draft prompt's common section (before the
 * honesty-words branch), so the teammate and visitor framings cannot drift.
 * The house-rule clause is load-bearing: workspace house rules ride every
 * draft, so the sentence itself must keep a house rule from re-reading the
 * reserved rule as a blanket billing ban. Q-5/Q-10 clean like its neighbors:
 * no dashes, curly apostrophes; gateway.test.ts pins it word for word.
 */
export const DRAFT_HANDOFF_SCOPE_WORDS =
  'That rule decides where a person must answer; it does not make every question an ' +
  'escalation. A billing question the provided Facts answer, such as one about the ' +
  'customer’s own charges, subscriptions, or invoices, is not a question about prices: ' +
  'answer it from those facts. The rule reserves Pigeon’s own pricing, contracts, and ' +
  'legal negotiation for a person, and it keeps that reserve over any house rule: no ' +
  'house rule makes a question the Facts answer into a reserved one.';

/**
 * The honesty-opener backstop: the prompt bans the label
 * opener; this deterministic pass guarantees it — a leading "Honest
 * answer:" label (any casing, optional markdown bold) is stripped before
 * the person reads the draft. The house pattern of Q-5 and Q-10: the
 * prompt asks, the pass guarantees. Module-private: the regression test
 * exercises it through the full draft pass, like the opener itself.
 */
function stripHonestyOpener(text: string): string {
  return text.replace(/^\s*\*{0,2}\s*honest answer\s*\*{0,2}\s*:\s*/i, '');
}

/**
 * Q-10: the house voice sets curly apostrophes and quote pairs (’ “ ”) —
 * the template copy already reads that way (PR #279); the model's output
 * does not. The prompt asks; this deterministic pass guarantees. Only prose
 * is touched: fenced code blocks, inline code spans, URLs and email
 * addresses pass through byte-identical (a person may copy and run them),
 * a quote whose side is unclear stays as written, and a second run changes
 * nothing. A straight quote glued directly to a URL counts as part of it.
 */
const VERBATIM_SEGMENT =
  /```[\s\S]*?```|`[^`\n]*`|https?:\/\/\S+|[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;

const WORD_CHAR = /[\p{L}\p{N}_]/u;

function curlyQuotesInProse(text: string, start: number, end: number): string {
  let out = '';
  for (let i = start; i < end; i += 1) {
    const ch = text[i];
    if (ch !== "'" && ch !== '"') {
      out += ch;
      continue;
    }
    // prev and next read the FULL string, not the slice: a quote flush
    // against a verbatim segment (href="https://…) keeps its real
    // neighbor instead of a slice edge that would read as end of text.
    const prev = text[i - 1] ?? '';
    const next = text[i + 1] ?? '';
    if (ch === "'") {
      // A contraction or possessive (don't, Nell's, teams') closes; one
      // opening a word ('tis) curls the other way. No clear side: leave it.
      out += WORD_CHAR.test(prev) ? '’' : WORD_CHAR.test(next) ? '‘' : ch;
      continue;
    }
    // A double quote opens after nothing, whitespace or an opening bracket
    // and closes before whitespace, a closing bracket or sentence
    // punctuation. Anything else is not clearly quotational: leave it.
    const prevOpens = prev === '' || /[\s([{]/.test(prev);
    const nextCloses = next === '' || /[\s)\]},.;:!?]/.test(next);
    out += prevOpens && !nextCloses ? '“' : !prevOpens && nextCloses ? '”' : ch;
  }
  return out;
}

/**
 * The deterministic pass customer-facing Ami prose goes through at every
 * edge its words cross: dashes flatten (Q-5), quotes curl (Q-10), code and
 * addresses survive byte-identical.
 */
export function typographicPass(text: string): string {
  let out = '';
  let cursor = 0;
  for (const match of text.matchAll(VERBATIM_SEGMENT)) {
    const start = match.index;
    if (start === undefined) continue;
    out += curlyQuotesInProse(text, cursor, start);
    out += match[0];
    cursor = start + match[0].length;
  }
  out += curlyQuotesInProse(text, cursor, text.length);
  return out;
}

interface ChatCompletionResponse {
  choices?: { message?: { content?: string } }[];
}

/** One sort: the model picks a pigeonhole and a 0-100 confidence. */
async function sortWithGateway(
  options: GatewayAmiOptions,
  request: SortRequest,
): Promise<SortOutcome> {
  const list = options.pigeonholes
    .map((hole) => `- ${hole.id}: ${hole.name} — ${hole.description}`)
    .join('\n');
  const content = await complete(options, [
    {
      role: 'system',
      content:
        'You triage customer email for a support team. Pick the pigeonhole the message belongs in ' +
        `and your confidence (0-100). Pigeonholes:\n${list}\n` +
        // W-29/A-3: the handoff rule rides the sort prompt too — a message
        // about prices, contracts or legal matters belongs with a person,
        // wherever the model's confidence would otherwise put it.
        `${HANDOFF_RULE_WORDS}\n` +
        // The rule above scopes what a person must answer, not every
        // question (Dec 10 production test: "How do I connect Slack so my
        // team gets pinged?" landed in the reserved hole at 96% — the
        // unscoped rule read as a sort instruction). Without this line a
        // plain product question drifts to the human queue.
        'That rule decides where a person must answer; it does not make every ' +
        'question an escalation. An ordinary how-to question about using the ' +
        'product belongs where how-to questions are sorted, even if you know ' +
        'the answer. The reserved human queue is only for messages a person ' +
        'must answer: contracts, legal matters, an upset customer, or an ' +
        'explicit request for a person.\n' +
        // CK-12: the settings panel promises "where it would land, and
        // why" — the reason is the why line's words, one sentence naming
        // what the message itself says.
        'Answer with JSON only: {"pigeonholeId": string, "confidence": number, ' +
        '"reason": string}. The reason is one plain sentence about what the ' +
        'message says that puts it there ("It asks for money back after a ' +
        'double charge.").',
    },
    { role: 'user', content: request.text },
  ]);
  const parsed = parseJsonObject(content) as {
    pigeonholeId?: string;
    confidence?: number;
    reason?: string;
  } | null;
  const pigeonholeId = parsed?.pigeonholeId ?? '';
  const confidence = parsed?.confidence ?? 0;
  if (!options.pigeonholes.some((hole) => hole.id === pigeonholeId)) {
    throw new Error(`The model named an unknown pigeonhole: ${pigeonholeId || '(none)'}.`);
  }
  const bounded = Math.max(0, Math.min(100, Math.round(confidence)));
  // The reason rides along when the model gave one; a model that omits it
  // still sorts, and the panel falls back to the confidence line. Q-5's
  // backstop applies to the reason too: it is displayed words (the sort
  // tester's why line), so no dash a model wrote anyway survives.
  const reason =
    typeof parsed?.reason === 'string' && parsed.reason.trim() !== ''
      ? typographicPass(stripDashes(parsed.reason.trim())).slice(0, 300)
      : undefined;
  return { pigeonholeId, confidence: bounded, reason };
}

/** One draft: the model writes the reply from the message and looked-up facts. */
async function draftWithGateway(
  options: GatewayAmiOptions,
  request: DraftRequest,
): Promise<DraftOutcome> {
  const facts = request.context.map((fact) => `- (${fact.provider}) ${fact.summary}`).join('\n');
  // W-44: the workspace's house rules ride every draft request, so a rule
  // added mid-day binds the very next draft.
  const rules = (request.houseRules ?? []).map((rule) => `- ${rule}`).join('\n');
  // NA-4 (the Dec 10 owner walk): the widget drafts for a site visitor; the
  // framing scopes the member how-to above to the signed-in app.
  const visitor = request.audience === 'site_visitor';
  const content = await complete(options, [
    {
      role: 'system',
      content:
        'You draft replies for a customer support team. Ground the reply in the facts provided. ' +
        (rules ? `Obey these house rules exactly:\n${rules}\n` : '') +
        // The product's own how-to rides every draft, so a how-to
        // question gets the actual steps instead of a stalling question.
        `${PRODUCT_HELP_WORDS}\n` +
        // AMI-2 (PR #285 retest): when the thread names the open question,
        // it is the assignment. Earlier questions the person already
        // answered stay answered; the draft does not re-answer them.
        "If the thread names the customer's latest unanswered message, write the reply to that " +
        'message only. Questions earlier in the thread that already have a reply after them are ' +
        'answered; do not answer them again.\n' +
        // NA-4: visitor framing, only for the widget path.
        (visitor ? `${VISITOR_WORDS}\n` : '') +
        // NA-1: the widget path's own knowledge, scoped by its caller.
        visitorKnowledgeWords(request.visitorKnowledge ?? []) +
        // W-29/A-3: the handoff rule rides the draft prompt — the model must
        // never write a reply about prices, contracts or legal matters; the
        // deterministic intake guard refuses to reach here with one anyway.
        `${HANDOFF_RULE_WORDS}\n` +
        // SR-2 (the live-fact billing fix): the scoping carve-out. Sits between the rule and
        // the honesty words so the model reads the scope before it reaches
        // the deferral template. Common code: both framings get it.
        `${DRAFT_HANDOFF_SCOPE_WORDS}\n` +
        // Drafts never promise a follow-up the approving
        // person would have to keep. The rule governs what a draft may say.
        // NA-2 (the Dec 10 owner walk): on the widget the example names the
        // visitor's next step, the Talk control.
        `${visitor ? DRAFT_HONESTY_WORDS_VISITOR : DRAFT_HONESTY_WORDS}\n` +
        // Q-5: the dash ban rides the prompt, for the models that obey.
        `${NO_DASH_RULE_WORDS}\n` +
        'Answer with JSON only: {"text": string}.',
    },
    {
      role: 'user',
      // AMI-2 (PR #285 retest): the thread is context, the open question is
      // the assignment. A draft asked about the whole transcript answered
      // a question the person had already replied to later in the thread.
      content:
        (request.openQuestion
          ? `Thread so far: ${request.text}\n\n` +
            `Reply only to the customer's latest unanswered message: ${request.openQuestion}`
          : `Message: ${request.text}`) + (facts ? `\nFacts:\n${facts}` : '\nNo connector facts.'),
    },
  ]);
  const parsed = parseJsonObject(content) as { text?: string } | null;
  if (!parsed?.text) {
    throw new Error('The model returned no draft text.');
  }
  // Q-5's backstop: the prompt asks, this guarantees — no dash a model
  // wrote anyway ever reaches a person. Q-10 rides the same pass:
  // the model's straight quotes curl, its code stays byte-identical. The
  // honesty opener is stripped on the same guarantee.
  const text = typographicPass(stripHonestyOpener(stripDashes(parsed.text)));
  // The Dec 10 tracing rule: report which hard-coded product-help steps
  // the draft's words repeat, so the pipeline records them as facts.
  return { text, productHelpSteps: usedProductHelpSteps(text) };
}

async function complete(
  options: GatewayAmiOptions,
  messages: { role: string; content: string }[],
): Promise<string> {
  const doFetch = options.fetchImpl ?? fetch;
  // The redaction pass (issue #333): the last step before the request
  // leaves, whatever path asked for the completion. 'full' is the
  // workspace's explicit choice to send the words as written; every other
  // value, including none, redacts.
  const outgoing =
    options.readingMode === 'full'
      ? messages
      : messages.map((message) => ({ ...message, content: redactSensitiveText(message.content) }));
  const response = await fetchWithDeadline(
    doFetch,
    GATEWAY_CHAT_URL,
    {
      method: 'POST',
      headers: {
        // (D-07): the explicit key wins; without one, this deployment's
        // Vercel OIDC token is fetched per request (never cached — tokens
        // rotate within the hour).
        authorization: `Bearer ${await gatewayBearer(options)}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ model: options.model ?? DEFAULT_GATEWAY_MODEL, messages: outgoing }),
    },
    GATEWAY_TIMEOUT_MS,
    () => new Error(`The AI gateway did not answer within ${GATEWAY_TIMEOUT_MS / 1000}s.`),
  );
  if (!response.ok) {
    throw new Error(`The AI gateway request failed (${response.status}).`);
  }
  const body = (await response.json()) as ChatCompletionResponse;
  const content = body.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || content === '') {
    throw new Error('The AI gateway returned no completion content.');
  }
  return content;
}

/**
 * The request's bearer token (D-07): the explicit AI_GATEWAY_API_KEY
 * when set, else the deployment's Vercel OIDC token. Neither available — a
 * non-Vercel self-host without a key, or a Vercel deployment whose OIDC
 * environment is broken — refuses loudly before any request leaves.
 */
async function gatewayBearer(options: GatewayAmiOptions): Promise<string> {
  if (options.apiKey) return options.apiKey;
  try {
    return await getVercelOidcToken();
  } catch (error) {
    throw new Error(
      'No AI gateway credentials: set AI_GATEWAY_API_KEY, or run on Vercel where the ' +
        'deployment OIDC token signs gateway requests instead.',
      { cause: error },
    );
  }
}

/** The model answers JSON, sometimes fenced; take the first balanced object. */
function parseJsonObject(text: string): Record<string, unknown> | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * The AmiModel a gateway key produces. Sorting and drafting speak for
 * themselves; connector lookups gather provider facts, which is the Ami
 * answers track's adapter work, and refuse loudly here.
 */
export function createGatewayAmiModel(options: GatewayAmiOptions, mode: AdapterMode): AmiModel {
  return {
    sort(request) {
      return sortWithGateway(options, request);
    },
    draft(_request) {
      return draftWithGateway(options, _request);
    },
    lookup(_request: LookupRequest): Promise<CustomerFact[]> {
      // The gateway model classifies and drafts; gathering provider facts is
      // the Ami answers track's adapter work (T4). Narrowed because a real
      // gateway model never runs in emulated mode.
      throw new AdapterNotImplementedError(
        'Ami connector lookups',
        mode === 'emulated' ? 'development' : mode,
      );
    },
  };
}
