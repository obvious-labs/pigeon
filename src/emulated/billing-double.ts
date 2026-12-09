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
import { takeBillingDecline } from './shared-faults';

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

/** An open checkout session: the request it was opened from, and its
 *  payment once the person completed it on the double's hosted page. */
interface OpenSession {
  request: CheckoutSessionRequest;
  completed: CompletedCheckout | null;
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

/**
 * The process-shared double the app edges use (actions, page return,
 * webhook): Stripe keeps a workspace's subscription and invoices across
 * requests, and so does the emulation. A per-call double forgot the very
 * subscription the declined checkout had set, so the W-74 retry found no
 * state and silently paid nothing (T9, W-74). Shared on `globalThis` —
 * Next.js bundles each server entry separately, so module-scoped state
 * would not cross the bundle boundary (the same split shared-faults
 * documents). Tests build their own instance with createBillingDouble()
 * for isolation; the state is keyed per organization, so a shared
 * instance cannot leak one workspace into another.
 */
const SHARED_KEY = '__pigeon_billingDouble';

export function sharedBillingDouble(): BillingDouble {
  const host = globalThis as typeof globalThis & { [SHARED_KEY]?: BillingDouble };
  host[SHARED_KEY] ??= createBillingDouble();
  return host[SHARED_KEY];
}

export function createBillingDouble(config: BillingDoubleConfig = {}): BillingDouble {
  const orgs = new Map<string, OrgState>();
  const sessions: CheckoutSession[] = [];
  const openSessions = new Map<string, OpenSession>();
  const invoices: AdapterInvoice[] = [];
  const paymentAttempts: { paid: boolean; at: string }[] = [];
  const { gate, switches } = createFaultGate('Billing');
  let declineNext = config.declineNextPayment ?? false;

  /** Consume the next-decline arm — the instance's own switch, or the
   *  shared one a checker armed through the dev fault route (W-74). */
  function takeDecline(): boolean {
    const armed = declineNext;
    declineNext = false;
    return armed || takeBillingDecline();
  }

  /** The first payment of a new subscription: 30 days out, or the trial's
   *  end when the checkout was a trial's "Add a card". */
  function periodEndAt(trialEndAt: string | undefined, now: Date): string {
    const end = new Date(now);
    end.setUTCDate(end.getUTCDate() + 30);
    return trialEndAt ?? end.toISOString();
  }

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
          firstPaymentDate: formatDate(new Date(periodEndAt(request.trialEndAt, new Date()))),
        },
      };
      sessions.push(session);
      openSessions.set(session.sessionId, { request, completed: null });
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
      const paid = !takeDecline();
      paymentAttempts.push({ paid, at: new Date().toISOString() });
      if (!state.subscription) return { paid: false, invoice: null };
      if (paid) {
        state.subscription = { ...state.subscription, status: 'active' };
      }
      // A retry pays the workspace's open invoice — the one the decline
      // issued — exactly as Stripe's own retry does (W-74); only when no
      // open invoice exists does the attempt open (and pay) a fresh one.
      const open = state.invoices.find((invoice) => invoice.status !== 'paid');
      if (open) {
        if (paid) {
          open.status = 'paid';
          open.paidAt = new Date().toISOString();
        }
        return { paid, invoice: { ...open } };
      }
      return { paid, invoice: issueInvoice(state, state.subscription.seats, paid) };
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

    async cancelSubscription(organizationId): Promise<AdapterSubscription | null> {
      await gate();
      const state = stateFor(organizationId);
      if (!state.subscription || state.subscription.status === 'canceled') return null;
      state.subscription = { ...state.subscription, status: 'canceled' };
      return { ...state.subscription };
    },

    async updateQuantity(organizationId, seats): Promise<AdapterSubscription | null> {
      await gate();
      const state = stateFor(organizationId);
      if (!state.subscription) return null;
      state.subscription = { ...state.subscription, seats };
      return { ...state.subscription };
    },

    async retrieveCheckoutSession(sessionId: string): Promise<CompletedCheckout | null> {
      await gate();
      const open = openSessions.get(sessionId);
      if (!open) return null;
      // The person pays on the hosted page and comes back: reading the
      // session back completes it. A card-change session stores the card
      // only (W-80); a trial's "Add a card" creates the subscription with
      // the trial still running and waits for its end to charge (W-70);
      // any other checkout charges the first month at once — paid, or
      // declined when the fault switch is armed (W-73, W-74).
      if (open.completed) return open.completed;
      const request = open.request;
      const state = stateFor(request.organizationId);
      const now = new Date();
      const card: CardOnFile = {
        stripePaymentMethodId: `pm_double_${sessionId}`,
        brand: config.card?.brand ?? 'Visa',
        last4: config.card?.last4 ?? '4242',
      };
      state.card = card;
      if (request.isCardChange) {
        open.completed = {
          organizationId: request.organizationId,
          card,
          subscription: null,
          invoice: null,
        };
        return { ...open.completed };
      }
      const declined = takeDecline();
      paymentAttempts.push({ paid: !declined, at: now.toISOString() });
      const subscription: AdapterSubscription = {
        stripeSubscriptionId: `sub_double_${request.organizationId.slice(0, 8)}`,
        status: declined ? 'past_due' : request.trialEndAt ? 'trialing' : 'active',
        seats: request.seats,
        currentPeriodEnd: periodEndAt(request.trialEndAt, now),
        cancelAt: null,
      };
      state.subscription = { ...subscription };
      // No invoice until money moves: a trial's first payment waits for the
      // trial's end (W-70); an ordinary checkout charges at once (W-73).
      const invoice = request.trialEndAt ? null : issueInvoice(state, request.seats, !declined);
      open.completed = { organizationId: request.organizationId, card, subscription, invoice };
      return { ...open.completed };
    },
  };
}
