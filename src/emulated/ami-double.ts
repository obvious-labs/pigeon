import type {
  CustomerFact,
  DraftRequest,
  DraftOutcome,
  AmiModel,
  LookupRequest,
  SortOutcome,
  SortRequest,
} from '@/integrations/ami/types';
import { AdapterFaultError } from '@/integrations/faults';
import { createFaultGate, type FaultSwitches } from './fault-gate';
import { takeAmiFault } from './ami-faults';

/**
 * The Ami model double (decision 0005): sorting with configurable confidence
 * so tests can exercise the 60% drafting threshold (W-30), drafting, and
 * connector lookups. Its failure mode — the model is down (W-33, W-37) — is
 * the fault switch.
 */

export interface AmiSorting {
  pigeonholeId: string;
  /** 0-100; the drafting threshold in the criteria is 60 (W-30). */
  confidence: number;
}

export interface AmiDoubleConfig {
  sorting?: AmiSorting;
  /**
   * The workspace's pigeonholes, so sort() can classify the message text the
   * way the real model would — from the hole names and descriptions it was
   * given. Without them sort() echoes the configured `sorting` verbatim.
   */
  pigeonholes?: { id: string; name: string; description: string }[];
  draftText?: string;
  /** Facts the lookup returns, filtered by the requested provider. */
  facts?: CustomerFact[];
}

export interface AmiDouble extends AmiModel {
  readonly switches: FaultSwitches;
  setSorting(sorting: AmiSorting): void;
  setDraftText(text: string): void;
  /** The house rules the last draft request carried (W-44's test seam). */
  lastDraftHouseRules(): string[] | undefined;
  /** The text the last sort request carried (A-4's test seam). */
  lastSortText(): string | undefined;
  /** The text the last draft request carried (A-4's test seam). */
  lastDraftText(): string | undefined;
  /** The query the last lookup request carried (A-4's test seam). */
  lastLookupQuery(): string | undefined;
  /** How many times sort() ran (AL-6's seam: an ask must not sort at all). */
  sortCallCount(): number;
}

const DEFAULT_SORTING: AmiSorting = { pigeonholeId: 'how-to', confidence: 95 };
const DEFAULT_DRAFT_TEXT = 'Here is a starting point for your reply.';

/** The confidence every scripted sort answers with, matched or fallback. */
const SCRIPTED_CONFIDENCE = 95;

/**
 * Words that describe no topic. The holes' descriptions are written as
 * sentences ("Someone wants a thing that does not exist yet."), so their
 * connective words must not become sort keywords.
 */
const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'any',
  'anyone',
  'are',
  'be',
  'been',
  'by',
  'do',
  'does',
  'for',
  'from',
  'how',
  'in',
  'is',
  'it',
  'its',
  'know',
  'may',
  'me',
  'my',
  'no',
  'not',
  'of',
  'on',
  'or',
  'someone',
  'that',
  'the',
  'their',
  'them',
  'they',
  'thing',
  'this',
  'to',
  'wants',
  'was',
  'yet',
  'you',
  'your',
]);

/**
 * Light suffix strip so the plural and verb forms a customer writes meet
 * the form the description uses: charge/charges/charged → charg,
 * invoice/invoices → invoic, refund/refunds/refunded → refund.
 */
function stem(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && word.endsWith('es')) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  if (word.length > 4 && word.endsWith('ed')) return word.slice(0, -2);
  if (word.length > 5 && word.endsWith('ing')) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith('e')) return word.slice(0, -1);
  return word;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9']+/)
    .filter(Boolean)
    .map(stem);
}

/**
 * The scripted sort (C-1, T12 2026-12-09): match the message's words against
 * each hole's name and description — the same two things the real model
 * reads — and answer the hole with the most distinct keyword matches. A tie
 * goes to the earlier match in the message, then to the hole listed first.
 * When nothing matches, the first hole stands in (the double must always
 * answer a real hole id). CK-12: the reason reports the matched words, so
 * the panel's why line is backed by the same rows the sort read.
 */
export function scriptedSort(
  text: string,
  pigeonholes: { id: string; name: string; description: string }[],
): { pigeonholeId: string; confidence: number; reason: string } {
  const tokens = tokenize(text);
  let best: { id: string; matches: number; firstIndex: number; words: string[] } | undefined;
  for (const hole of pigeonholes) {
    const keywords = new Set(
      tokenize(`${hole.name} ${hole.description}`).filter((word) => !STOP_WORDS.has(word)),
    );
    const matched = new Set(tokens.filter((token) => keywords.has(token)));
    if (matched.size === 0) continue;
    const firstIndex = tokens.findIndex((token) => matched.has(token));
    if (
      !best ||
      matched.size > best.matches ||
      (matched.size === best.matches && firstIndex < best.firstIndex)
    ) {
      best = { id: hole.id, matches: matched.size, firstIndex, words: [...matched] };
    }
  }
  const words = best?.words ?? [];
  const reason =
    words.length > 0
      ? `It mentions ${words.slice(0, 4).join(', ')}.`
      : 'Nothing in it matches a pigeonhole, so it lands in the first one.';
  return {
    pigeonholeId: best?.id ?? pigeonholes[0]?.id ?? DEFAULT_SORTING.pigeonholeId,
    confidence: SCRIPTED_CONFIDENCE,
    reason,
  };
}

function assertValidSorting(sorting: AmiSorting): void {
  if (!Number.isInteger(sorting.confidence) || sorting.confidence < 0 || sorting.confidence > 100) {
    throw new Error(`Confidence must be a whole number from 0 to 100, got ${sorting.confidence}.`);
  }
}

export function createAmiDouble(config: AmiDoubleConfig = {}): AmiDouble {
  const { gate, switches } = createFaultGate('The AI model');
  // An explicitly configured sorting is the tests' override; without one,
  // a double given the workspace's holes classifies the message text.
  let sorting: AmiSorting | undefined = config.sorting;
  const pigeonholes = config.pigeonholes ?? [];
  let draftText = config.draftText ?? DEFAULT_DRAFT_TEXT;
  const facts: CustomerFact[] = config.facts ?? [];
  let lastHouseRules: string[] | undefined;
  let lastSortText: string | undefined;
  let lastDraftText: string | undefined;
  let lastLookupQuery: string | undefined;
  let sortCallCount = 0;
  if (sorting) assertValidSorting(sorting);

  // The shared AI fault (armed through the dev fault route with
  // target "ami") rides the same gate as the per-instance switches:
  // whichever is armed, every gated call fails with the double's own
  // failure mode — the model is down (decision 0005, W-33/W-37).
  async function gated(): Promise<void> {
    await gate();
    const shared = takeAmiFault();
    if (shared) {
      throw new AdapterFaultError({
        kind: shared.kind,
        message: shared.message ?? 'The AI model is not responding right now.',
      });
    }
  }

  return {
    switches,
    setSorting(next) {
      assertValidSorting(next);
      sorting = next;
    },
    setDraftText(text) {
      draftText = text;
    },
    lastDraftHouseRules() {
      return lastHouseRules;
    },
    lastSortText() {
      return lastSortText;
    },
    lastDraftText() {
      return lastDraftText;
    },
    lastLookupQuery() {
      return lastLookupQuery;
    },
    sortCallCount() {
      return sortCallCount;
    },

    async sort(request: SortRequest): Promise<SortOutcome> {
      await gated();
      sortCallCount += 1;
      lastSortText = request.text;
      return sorting ? { ...sorting } : scriptedSort(request.text, pigeonholes);
    },

    async lookup(request: LookupRequest) {
      await gated();
      lastLookupQuery = request.query;
      return facts.filter((fact) => fact.provider === request.provider);
    },

    async draft(request: DraftRequest): Promise<DraftOutcome> {
      await gated();
      lastHouseRules = request.houseRules;
      lastDraftText = request.text;
      return { text: draftText };
    },
  };
}
