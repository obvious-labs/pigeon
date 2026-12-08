import type {
  CustomerFact,
  DraftRequest,
  DraftOutcome,
  AmiModel,
  LookupRequest,
  SortOutcome,
  SortRequest,
} from '@/integrations/ami/types';
import { createFaultGate, type FaultSwitches } from './fault-gate';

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
  draftText?: string;
  /** Facts the lookup returns, filtered by the requested provider. */
  facts?: CustomerFact[];
}

export interface AmiDouble extends AmiModel {
  readonly switches: FaultSwitches;
  setSorting(sorting: AmiSorting): void;
  setDraftText(text: string): void;
}

const DEFAULT_SORTING: AmiSorting = { pigeonholeId: 'how-to', confidence: 95 };
const DEFAULT_DRAFT_TEXT = 'Here is a starting point for your reply.';

function assertValidSorting(sorting: AmiSorting): void {
  if (!Number.isInteger(sorting.confidence) || sorting.confidence < 0 || sorting.confidence > 100) {
    throw new Error(`Confidence must be a whole number from 0 to 100, got ${sorting.confidence}.`);
  }
}

export function createAmiDouble(config: AmiDoubleConfig = {}): AmiDouble {
  const { gate, switches } = createFaultGate('The AI model');
  let sorting: AmiSorting = config.sorting ?? DEFAULT_SORTING;
  let draftText = config.draftText ?? DEFAULT_DRAFT_TEXT;
  const facts: CustomerFact[] = config.facts ?? [];
  assertValidSorting(sorting);

  return {
    switches,
    setSorting(next) {
      assertValidSorting(next);
      sorting = next;
    },
    setDraftText(text) {
      draftText = text;
    },

    async sort(request: SortRequest): Promise<SortOutcome> {
      await gate();
      void request;
      return { ...sorting };
    },

    async lookup(request: LookupRequest) {
      await gate();
      return facts.filter((fact) => fact.provider === request.provider);
    },

    async draft(request: DraftRequest): Promise<DraftOutcome> {
      await gate();
      void request;
      return { text: draftText };
    },
  };
}
