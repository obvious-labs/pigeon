/**
 * The AI model behind Ami (decision 0005). Intent only: no SDK types and no
 * vendor names — model identity is a config value for the real adapter.
 */

export interface SortRequest {
  conversationId: string;
  text: string;
}

/** Where a message belongs and how sure the model is (0-100). */
export interface SortOutcome {
  pigeonholeId: string;
  confidence: number;
  /** The sort's own words for why (CK-12); optional, so older doubles hold. */
  reason?: string;
}

export type LookupProvider = 'stripe' | 'github' | 'notion';

export interface LookupRequest {
  provider: LookupProvider;
  query: string;
}

/** A fact a connector returned, ready to ground a draft. */
export interface CustomerFact {
  provider: LookupProvider;
  summary: string;
}

export interface DraftRequest {
  conversationId: string;
  /** The message the draft answers. */
  text: string;
  /** Facts from the connector lookups, so drafts cite real context. */
  context: CustomerFact[];
  /**
   * The workspace's house rules in plain words (W-44): Ami obeys them from
   * the next message on, so every draft request carries the current list.
   */
  houseRules?: string[];
}

export interface DraftOutcome {
  text: string;
}

export interface AmiModel {
  sort(request: SortRequest): Promise<SortOutcome>;
  lookup(request: LookupRequest): Promise<CustomerFact[]>;
  draft(request: DraftRequest): Promise<DraftOutcome>;
}
