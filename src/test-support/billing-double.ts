import type {
  AdapterInvoice,
  AdapterSubscription,
  BillingAdapter,
  CardOnFile,
  CheckoutSession,
  CheckoutSessionRequest,
  CompletedCheckout,
} from '@/integrations/billing/types';
import { FLOCK_SEAT_PRICE_CENTS } from '@/integrations/billing/types';
import { createFaultGate, type FaultSwitches } from './fault-gate';

/**
 * The billing double: Pigeon's own Stripe Billing, emulated (decision 0008).
 * Stateful, so a test walks the flows the criteria name — checkout, card
 * change, invoices, a declined payment and its retry — with amounts the
 * adapter itself computes from seats × $29.00, the same arithmetic Stripe
 * does (W-77). Card numbers exist only as brand + last4; the double has
 * nowhere to put one, mirroring the real hosted page (W-70, W-80).
 */

export interface BillingDoubleConfig {
  /** The first card checkout adds. Tests that vary it override the last4. */
  card?: CardOnFile;
  /** Arm the next checkout's payment to decline (W-74). */
  declineNextPayment?: boolean;
}

export interface BillingDouble extends BillingAdapter {
  readonly switches: FaultSwitches;
  /** Checkout sessions the double opened, oldest first. */
  readonly sessions: readonly CheckoutSession[];
  /** Invoices the double issued, oldest first (W-73). */
  readonly invoices: readonly AdapterInvoice[];
  /** Payments the double attempted, with their outcome (W-74). */
  readonly paymentAttempts: readonly { paid: boolean; at: string }[];
  /** Arm the next payment attempt to decline (W-74). */
  declineNextPayment(): void;
  /**
   * Put the org on a live subscription, as a completed checkout would
   * (W-70): lets a test exercise cancel, resume and retry flows.
   */
  seedSubscription(input: {
    organizationId: string;
    seats: number;
    currentPeriodEnd: string;
  }): AdapterSubscription;
}

interface OrgState {
  card: CardOnFile | null;
  subscription: AdapterSubscription | null;
  invoices: AdapterInvoice[];
}

function formatDate(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
}

export function createBillingDouble(config: BillingDoubleConfig = {}): BillingDouble {
  const orgs = new Map<string, OrgState>();
  const sessions: CheckoutSession[] = [];
  const invoices: AdapterInvoice[] = [];
  const paymentAttempts: { paid: boolean; at: string }[] = [];
  const { gate, switches } = createFaultGate('Billing');
  let declineNext = config.declineNextPayment ?? false;

  function stateFor(organizationId: string): OrgState {
    let state = orgs.get(organizationId);
    if (!state) {
      state = { card: config.card ?? null, subscription: null, invoices: [] };
      orgs.set(organizationId, state);
    }
    return state;
  }

  function issueInvoice(state: OrgState, seats: number, paid: boolean): AdapterInvoice {
    const now = new Date();
    const invoice: AdapterInvoice = {
      stripeInvoiceId: `in_double_${invoices.length + 1}`,
      amountCents: seats * FLOCK_SEAT_PRICE_CENTS,
      currency: 'usd',
      status: paid ? 'paid' : 'open',
      periodStart: now.toISOString(),
      paidAt: paid ? now.toISOString() : null,
      hostedInvoiceUrl: `https://billing.stripe.test/invoice/${invoices.length + 1}`,
    };
    invoices.push(invoice);
    state.invoices.push(invoice);
    return invoice;
  }

  return {
    switches,
    sessions,
    invoices,
    paymentAttempts,
    declineNextPayment() {
      declineNext = true;
    },

    seedSubscription(input) {
      const state = stateFor(input.organizationId);
      state.subscription = {
        stripeSubscriptionId: `sub_double_${input.organizationId.slice(0, 8)}`,
        status: 'active',
        seats: input.seats,
        currentPeriodEnd: input.currentPeriodEnd,
        cancelAt: null,
      };
      return { ...state.subscription };
    },

    async createCheckoutSession(request: CheckoutSessionRequest): Promise<CheckoutSession> {
      await gate();
      const total = request.seats * FLOCK_SEAT_PRICE_CENTS;
      const firstPayment = new Date();
      firstPayment.setUTCDate(firstPayment.getUTCDate() + 30);
      const session: CheckoutSession = {
        url: `https://checkout.stripe.test/c/pay_${sessions.length + 1}`,
        sessionId: `cs_double_${sessions.length + 1}`,
        display: {
          planName: 'Flock',
          seats: request.seats,
          total: `$${(total / 100).toFixed(2)}`,
          firstPaymentDate: formatDate(firstPayment),
        },
      };
      sessions.push(session);
      return session;
    },

    async getCardOnFile(organizationId): Promise<CardOnFile | null> {
      await gate();
      return stateFor(organizationId).card;
    },

    async updateCard(organizationId, stripePaymentMethodId): Promise<CardOnFile> {
      await gate();
      const state = stateFor(organizationId);
      state.card = {
        stripePaymentMethodId,
        brand: 'Visa',
        last4: config.card?.last4 ?? '4242',
      };
      return { ...state.card };
    },

    async listInvoices(organizationId): Promise<AdapterInvoice[]> {
      await gate();
      return stateFor(organizationId).invoices.map((invoice) => ({ ...invoice }));
    },

    async retryPayment(organizationId) {
      await gate();
      const state = stateFor(organizationId);
      const paid = !declineNext;
      declineNext = false;
      paymentAttempts.push({ paid, at: new Date().toISOString() });
      if (!state.subscription) return { paid: false, invoice: null };
      const invoice = issueInvoice(state, state.subscription.seats, paid);
      if (paid) {
        state.subscription = { ...state.subscription, status: 'active' };
      }
      return { paid, invoice };
    },

    async getSubscription(organizationId): Promise<AdapterSubscription | null> {
      await gate();
      const state = stateFor(organizationId);
      return state.subscription ? { ...state.subscription } : null;
    },

    async cancelAtPeriodEnd(organizationId): Promise<AdapterSubscription> {
      await gate();
      const state = stateFor(organizationId);
      if (!state.subscription) throw new Error('No subscription to cancel.');
      state.subscription = { ...state.subscription, cancelAt: state.subscription.currentPeriodEnd };
      return { ...state.subscription };
    },

    async resumeSubscription(organizationId): Promise<AdapterSubscription> {
      await gate();
      const state = stateFor(organizationId);
      if (!state.subscription) throw new Error('No subscription to resume.');
      state.subscription = { ...state.subscription, cancelAt: null };
      return { ...state.subscription };
    },

    async retrieveCheckoutSession(): Promise<CompletedCheckout | null> {
      await gate();
      // The emulated checkout completes in-process (no hosted page to come
      // back from), so no session is ever read back on the emulated walk.
      return null;
    },
  };
}
