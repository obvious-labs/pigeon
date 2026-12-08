import type {
  RefundOutcome,
  RefundRequest,
  StripeCharge,
  StripeConnector,
  StripeConnectResult,
  StripeInvoice,
  StripeSubscription,
} from '@/integrations/stripe/types';
import { STRIPE_REFUND_CAP_USD } from '@/integrations/stripe/types';
import { createFaultGate, type FaultSwitches } from './fault-gate';

/**
 * The Stripe connector double: test mode only, ever. Connecting a live
 * account is refused with the W-54 copy; refunds require a person's approval
 * and stay under the $200 cap (W-29).
 */

export interface StripeCustomerFixture {
  customerId: string;
  charges: StripeCharge[];
  subscriptions: StripeSubscription[];
  invoices: StripeInvoice[];
}

export interface StripeDoubleConfig {
  /** The connected account key; must be a test key. */
  accountKey?: string;
  customers?: StripeCustomerFixture[];
}

export interface StripeRefund {
  chargeId: string;
  amountUsd: number;
  refundId: string;
}

export interface StripeDouble extends StripeConnector {
  readonly switches: FaultSwitches;
  /** Refunds the double accepted, oldest first. */
  readonly refunds: readonly StripeRefund[];
  readonly accountKey: string;
}

const LIVE_ACCOUNT_COPY = 'That Stripe account is live. Connect a test account.';
const LIVE_PREFIXES = ['sk_live_', 'pk_live_'];

function isLiveAccountKey(key: string): boolean {
  return LIVE_PREFIXES.some((prefix) => key.startsWith(prefix));
}

export function createStripeDouble(config: StripeDoubleConfig = {}): StripeDouble {
  const accountKey = config.accountKey ?? 'sk_test_birdseed';
  if (isLiveAccountKey(accountKey)) {
    throw new Error('A Stripe double must be created with a test key.');
  }
  const customers: StripeCustomerFixture[] = config.customers ?? [];
  const refunds: StripeRefund[] = [];
  const { gate, switches } = createFaultGate('Stripe');

  return {
    switches,
    refunds,
    accountKey,

    async connect(key: string): Promise<StripeConnectResult> {
      await gate();
      if (isLiveAccountKey(key)) {
        return { ok: false, code: 'live_account', reason: LIVE_ACCOUNT_COPY };
      }
      return { ok: true, accountMode: 'test' };
    },

    async getCustomerSnapshot(customerId) {
      await gate();
      const customer = customers.find((c) => c.customerId === customerId);
      if (!customer) return null;
      return {
        ...customer,
        charges: customer.charges.map((charge) => ({ ...charge })),
        subscriptions: customer.subscriptions.map((subscription) => ({ ...subscription })),
        invoices: customer.invoices.map((invoice) => ({ ...invoice })),
      };
    },

    async createRefund(request: RefundRequest): Promise<RefundOutcome> {
      await gate();
      const customer = customers.find((c) =>
        c.charges.some((charge) => charge.id === request.chargeId),
      );
      const charge = customer?.charges.find((c) => c.id === request.chargeId);
      if (!charge) {
        return {
          ok: false,
          code: 'unknown_charge',
          reason: `No charge has id ${request.chargeId}.`,
        };
      }
      if (request.approvedBy === null) {
        return { ok: false, code: 'not_approved', reason: 'A person must approve a refund first.' };
      }
      if (request.amountUsd > STRIPE_REFUND_CAP_USD) {
        return {
          ok: false,
          code: 'over_cap',
          reason: `The Stripe connector allows refunds up to $${STRIPE_REFUND_CAP_USD}.`,
        };
      }
      if (request.amountUsd > charge.amountUsd) {
        return {
          ok: false,
          code: 'over_charge',
          reason: `The charge is $${charge.amountUsd}; a refund cannot exceed it.`,
        };
      }
      const refundId = `re_${refunds.length + 1}`;
      refunds.push({ chargeId: request.chargeId, amountUsd: request.amountUsd, refundId });
      return { ok: true, refundId };
    },
  };
}
