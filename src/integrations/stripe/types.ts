/**
 * The Stripe connector (decision 0008): the team's own account, test accounts
 * only in v1. Reads charges, subscriptions and invoices; refunds only what a
 * person approved, up to the cap (W-54, W-29).
 */

/** Ami never refunds more than the Stripe connector allows (W-29). */
export const STRIPE_REFUND_CAP_USD = 200;

export interface StripeCharge {
  id: string;
  amountUsd: number;
  status: 'succeeded' | 'refunded' | 'failed';
  description?: string;
}

export interface StripeSubscription {
  id: string;
  planName: string;
  status: 'trialing' | 'active' | 'canceled';
}

export interface StripeInvoice {
  id: string;
  number: string;
  totalUsd: number;
  status: 'paid' | 'open' | 'void';
}

export interface CustomerBillingSnapshot {
  customerId: string;
  charges: StripeCharge[];
  subscriptions: StripeSubscription[];
  invoices: StripeInvoice[];
}

/**
 * A successful connect names the account it proved (decision D-1): the real
 * adapter reads it from GET /v1/account, the double answers its scripted
 * name. Never blank — a nameless connect fails instead.
 */
export type StripeConnectResult =
  | { ok: true; accountMode: 'test'; accountName: string }
  | {
      ok: false;
      code: 'live_account' | 'secret_key' | 'bad_key' | 'unreachable' | 'missing_permission';
      reason: string;
    };

export interface RefundRequest {
  chargeId: string;
  amountUsd: number;
  /** Who approved the refund — a person, never Ami (W-29). */
  approvedBy: string | null;
}

/**
 * A refund that cannot run because the stored key is not a restricted test
 * key (W-54: test mode only, ever) or none is stored. The reason carries the
 * exact W-54 copy the connect refusals use.
 */
export type RefundOutcome =
  | { ok: true; refundId: string }
  | {
      ok: false;
      code:
        | 'over_cap'
        | 'not_approved'
        | 'unknown_charge'
        | 'over_charge'
        | 'key_refused'
        | 'refund_failed';
      reason: string;
    };

export interface StripeConnector {
  connect(accountKey: string): Promise<StripeConnectResult>;
  getCustomerSnapshot(customerId: string): Promise<CustomerBillingSnapshot | null>;
  createRefund(request: RefundRequest): Promise<RefundOutcome>;
}
