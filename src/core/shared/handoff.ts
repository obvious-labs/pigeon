/**
 * The handoff rule (W-29, audit A-3): prices, contracts and legal matters
 * always go to a person, whatever the autonomy level. The rule lives here
 * once — the gateway prompts quote its words and intake runs its guard —
 * so the model's behavior can never be the only thing standing between a
 * customer's contract question and a person.
 *
 * Layer-neutral (core/shared): db, core and integrations may all import it.
 */

/** The handoff reasons the schema holds (W-34); the words the chips render.
 *  W-2/W-3 added two values the detector never returns: a visitor who asked
 *  for a person with no price/contract/legal trigger in the thread is tagged
 *  honestly (`asked_for_person`), and a holding reply — Ami promising a
 *  person will answer — moves the thread with `ami_stepped_back` so the
 *  queue shows why a person owes the reply. */
export type HandoffReason =
  | 'contract_question'
  | 'upset_twice'
  | 'legal_and_security'
  | 'asked_for_person'
  | 'ami_stepped_back';

/**
 * The rule's exact words, quoted in the sort and draft prompts (Q-5: the
 * product's own words in one place). The deterministic guard enforces the
 * same rule in code, so a model that ignores the prompt still cannot draft
 * on these conversations.
 */
export const HANDOFF_RULE_WORDS =
  'Never draft or answer questions about prices, contracts, or legal matters — hand those to a person.';

/**
 * The message text the guard inspects: a conversation's subject plus the
 * body of its latest incoming message (A-4: the body is part of what Ami
 * reads, and part of what the guard must see).
 */
function handoffGuardText(parts: { subject: string; latestIncomingBody?: string | null }): string {
  return `${parts.subject}\n${parts.latestIncomingBody ?? ''}`.toLowerCase();
}

/** The price/contract/legal vocabulary the guard matches, word-bounded. */
const HANDOFF_TRIGGERS: ReadonlyArray<{ reason: HandoffReason; words: RegExp[] }> = [
  {
    reason: 'contract_question',
    words: [
      /\bcontract(s)?\b/,
      /\bterms of service\b/,
      /\bterms\b/,
      /\bsla\b/,
      /\bmaster service agreement\b/,
      /\bmsa\b/,
      /\bstatement of work\b/,
      /\bsow\b/,
      /\brenewal\b/,
      /\bprocurement\b/,
    ],
  },
  {
    reason: 'legal_and_security',
    words: [
      /\blegal\b/,
      /\blawyer\b/,
      /\battorney\b/,
      /\blawsuit\b/,
      /\blitigation\b/,
      /\bsubpoena\b/,
      /\bgdpr\b/,
      /\bccpa\b/,
      /\bdata processing agreement\b/,
      /\bdpa\b/,
      /\bsecurity questionnaire\b/,
      /\bsoc ?2\b/,
      /\biso 27001\b/,
      /\bhipaa\b/,
      /\blegal hold\b/,
      /\bcease and desist\b/,
    ],
  },
  {
    reason: 'contract_question',
    words: [
      /\bprice\b/,
      /\bprices\b/,
      /\bpricing\b/,
      /\bquote\b/,
      /\bquotation\b/,
      /\bdiscount\b/,
      /\binvoice amount\b/,
      /\brate card\b/,
      /\bhow much (does|would|do) .*cost\b/,
      /\bcost\b/,
    ],
  },
];

/**
 * The handoff reason a price/contract/legal message must carry, or null
 * when the rule does not bind it. First match wins; the reasons are the
 * schema's own closed set (W-34).
 */
export function handoffReasonFor(parts: {
  subject: string;
  latestIncomingBody?: string | null;
}): HandoffReason | null {
  const text = handoffGuardText(parts);
  if (text.trim() === '') {
    return null;
  }
  for (const group of HANDOFF_TRIGGERS) {
    if (group.words.some((word) => word.test(text))) {
      return group.reason;
    }
  }
  return null;
}
