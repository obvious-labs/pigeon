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

export type StripeConnectResult =
  | { ok: true; accountMode: 'test' }
  | {
      ok: false;
      code: 'live_account' | 'secret_key' | 'bad_key' | 'unreachable';
      reason: string;
    };

export interface RefundRequest {
  chargeId: string;
  amountUsd: number;
  /** Who approved the refund — a person, never Ami (W-29). */
  approvedBy: string | null;
}

export type RefundOutcome =
  | { ok: true; refundId: string }
  | {
      ok: false;
      code: 'over_cap' | 'not_approved' | 'unknown_charge' | 'over_charge';
      reason: string;
    };

export interface StripeConnector {
  connect(accountKey: string): Promise<StripeConnectResult>;
  getCustomerSnapshot(customerId: string): Promise<CustomerBillingSnapshot | null>;
  createRefund(request: RefundRequest): Promise<RefundOutcome>;
}
