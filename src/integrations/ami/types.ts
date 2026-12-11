/**
 * The AI model behind Ami (decision 0005). Intent only: no SDK types and no
 * vendor names — model identity is a config value for the real adapter.
 */

export interface SortRequest {
  conversationId: string;
  text: string;
}

/**
 * What the workspace lets Ami read (issue #333): 'redact' (the default)
 * replaces common secret shapes with typed placeholders before a request
 * leaves through the gateway; 'full' sends the words as written. The
 * workspace's column (organization.amiReading) names the value; the
 * gateway is where it acts.
 */
export type AmiReadingMode = 'redact' | 'full';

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
  /** The fact's own source link, when the provider gave one (W-22). */
  sourceUrl?: string;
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
  /**
   * The customer's latest message no person has replied to after it
   * (AMI-2, PR #285 retest): when the thread carries it, the draft answers
   * only this message and leaves the questions a person already answered
   * answered. Absent when every customer message is answered or the
   * adapter drafts without thread state.
   */
  openQuestion?: string;
  /**
   * Who the draft speaks to (NA-4, the Dec 10 owner walk). Absent or
   * 'customer': the email pipeline's customer thread. 'site_visitor': a
   * visitor on the product's public site through the chat widget — the
   * draft answers as the product's support for visitors (what the product
   * is and does), never as in-app how-to for signed-in members.
   */
  audience?: 'customer' | 'site_visitor';
  /**
   * Knowledge facts only the widget answering path knows (NA-1): how to
   * sign up for the hosted product. The caller passes them only when they
   * are true of the widget's own product, so their scope is the caller's
   * honesty, never the model's. The gateway quotes them as facts the draft
   * may answer from directly, like the connector facts beside them.
   */
  visitorKnowledge?: string[];
}

export interface DraftOutcome {
  text: string;
  /**
   * The product-help steps (the hard-coded paragraph) the draft drew
   * on, detected by each step's distinctive fragment. The answer pipeline
   * records them as facts (source "Pigeon docs") so the evidence card
   * shows what the draft's words stand on — the owner's Dec 10 tracing
   * rule for PR #249's copy.
   */
  productHelpSteps?: string[];
}

export interface AmiModel {
  sort(request: SortRequest): Promise<SortOutcome>;
  lookup(request: LookupRequest): Promise<CustomerFact[]>;
  draft(request: DraftRequest): Promise<DraftOutcome>;
}
