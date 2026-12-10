/**
 * The real Stripe adapter (W-54): validates a pasted restricted test key
 * against the Stripe REST API before the connector records a connection,
 * reads the billing snapshot (charges, subscriptions, invoices) and executes
 * person-approved refunds under the cap. Test mode only, ever; a live key is
 * refused before any request leaves. fetch is injected so tests run offline.
 *
 * Reads are on demand with no persistence (decision D-4): every method takes
 * the workspace's stored key through the connector options and nothing is
 * written outside Stripe.
 */
import { fetchWithDeadline } from '../deadline';
import {
  STRIPE_BAD_KEY_COPY,
  STRIPE_LIVE_ACCOUNT_COPY,
  STRIPE_MISSING_PERMISSION_COPY,
  STRIPE_SECRET_KEY_COPY,
  classifyStripeKey,
} from './keys';
import {
  STRIPE_REFUND_CAP_USD,
  type CustomerBillingSnapshot,
  type RefundOutcome,
  type RefundRequest,
  type StripeCharge,
  type StripeConnectResult,
  type StripeConnector,
  type StripeInvoice,
  type StripeSubscription,
} from './types';

export interface StripeRealOptions {
  fetchImpl?: typeof fetch;
  /**
   * The workspace's stored restricted test key (the connect flow persists it
   * on the connector row). Snapshot and refund read and write with it; the
   * pasted key in connect() is validated first and then stored by the caller.
   */
  accountKey?: string;
}

const STRIPE_API_BASE = 'https://api.stripe.com/v1';
const STRIPE_TIMEOUT_MS = 10_000;
/** The words when the connector holds no key to read or refund with. */
const NO_KEY_WORDS = 'The Stripe connection has no key recorded. Connect Stripe again.';

/** The minimum honest read window per Stripe list call (D-4: on demand). */
const LIST_LIMIT = 10;

/** Shapes of the Stripe REST answers this adapter reads. Only the fields used. */
interface StripeApiCharge {
  id?: string;
  amount?: number;
  status?: string;
  refunded?: boolean;
  amount_refunded?: number;
  description?: string | null;
}

interface StripeApiSubscription {
  id?: string;
  status?: string;
  items?: {
    data?: Array<{
      plan?: { nickname?: string | null };
      price?: { nickname?: string | null; id?: string };
    }>;
  };
}

interface StripeApiInvoice {
  id?: string;
  number?: string;
  total?: number;
  status?: string;
}

interface StripeApiAccount {
  id?: string;
  settings?: { dashboard?: { display_name?: string | null } };
  business_profile?: { name?: string | null };
}

interface StripeApiRefund {
  id?: string;
}

/** The real account name off the account object, or the account id — never blank. */
function accountNameFrom(account: StripeApiAccount): string {
  return (
    account.settings?.dashboard?.display_name ?? account.business_profile?.name ?? account.id ?? ''
  );
}

function centsToUsd(cents: number | undefined): number {
  return typeof cents === 'number' ? cents / 100 : 0;
}

/**
 * Charges → the snapshot's charge rows. A pending charge is skipped: it is
 * neither succeeded nor failed, the two settled states the snapshot's type
 * names, and guessing one would lie about the money.
 */
function chargesFrom(data: StripeApiCharge[]): StripeCharge[] {
  const rows: StripeCharge[] = [];
  for (const charge of data) {
    if (typeof charge.id !== 'string') continue;
    if (charge.status === 'succeeded') {
      const refunded =
        charge.refunded === true ||
        (typeof charge.amount === 'number' &&
          charge.amount > 0 &&
          charge.amount_refunded === charge.amount);
      rows.push({
        id: charge.id,
        amountUsd: centsToUsd(charge.amount),
        status: refunded ? 'refunded' : 'succeeded',
        ...(typeof charge.description === 'string' ? { description: charge.description } : {}),
      });
    } else if (charge.status === 'failed') {
      rows.push({
        id: charge.id,
        amountUsd: centsToUsd(charge.amount),
        status: 'failed',
        ...(typeof charge.description === 'string' ? { description: charge.description } : {}),
      });
    }
  }
  return rows;
}

/**
 * Subscriptions → the snapshot's subscription rows, plan name from the
 * item's plan or price nickname with Stripe's own price id as the honest
 * fallback (never an invented name). Statuses the type does not name
 * (past_due, unpaid, …) are skipped like pending charges.
 */
function subscriptionsFrom(data: StripeApiSubscription[]): StripeSubscription[] {
  const rows: StripeSubscription[] = [];
  for (const subscription of data) {
    if (typeof subscription.id !== 'string') continue;
    if (
      subscription.status !== 'trialing' &&
      subscription.status !== 'active' &&
      subscription.status !== 'canceled'
    ) {
      continue;
    }
    const item = subscription.items?.data?.[0];
    const planName =
      item?.plan?.nickname ?? item?.price?.nickname ?? item?.price?.id ?? subscription.id;
    rows.push({ id: subscription.id, planName, status: subscription.status });
  }
  return rows;
}

/** Invoices → the snapshot's invoice rows; draft and uncollectible are skipped. */
function invoicesFrom(data: StripeApiInvoice[]): StripeInvoice[] {
  const rows: StripeInvoice[] = [];
  for (const invoice of data) {
    if (typeof invoice.id !== 'string') continue;
    if (invoice.status !== 'paid' && invoice.status !== 'open' && invoice.status !== 'void') {
      continue;
    }
    rows.push({
      id: invoice.id,
      number: invoice.number ?? invoice.id,
      totalUsd: centsToUsd(invoice.total),
      status: invoice.status,
    });
  }
  return rows;
}

export function createStripeRealConnector(options: StripeRealOptions = {}): StripeConnector {
  const doFetch = options.fetchImpl ?? fetch;

  /** A Stripe read the API refused, carrying the HTTP status. */
  class StripeReadError extends Error {
    constructor(
      readonly status: number,
      message: string,
    ) {
      super(message);
      this.name = 'StripeReadError';
    }
  }

  /** One deadline-bounded Stripe GET; a non-JSON body reads as a failed call. */
  async function getStripeJson<T>(path: string, key: string): Promise<T> {
    const response = await fetchWithDeadline(
      doFetch,
      `${STRIPE_API_BASE}${path}`,
      { method: 'GET', headers: { Authorization: `Bearer ${key}` } },
      STRIPE_TIMEOUT_MS,
      () => new Error('The Stripe request did not settle.'),
    );
    if (!response.ok) {
      throw new StripeReadError(
        response.status,
        `Stripe refused the read of ${path} (HTTP ${response.status}).`,
      );
    }
    return (await response.json()) as T;
  }

  async function connect(accountKey: string): Promise<StripeConnectResult> {
    const shape = classifyStripeKey(accountKey);
    if (shape === 'live') {
      return { ok: false, code: 'live_account', reason: STRIPE_LIVE_ACCOUNT_COPY };
    }
    if (shape === 'secret_test') {
      return { ok: false, code: 'secret_key', reason: STRIPE_SECRET_KEY_COPY };
    }
    if (shape !== 'restricted_test') {
      return { ok: false, code: 'bad_key', reason: STRIPE_BAD_KEY_COPY };
    }
    // The key's shape says test-restricted; the API call proves it. The
    // account read both proves the key and names the account (D-1): a key
    // without Accounts read fails here with the honest words, never a
    // blank or fabricated name.
    try {
      const response = await fetchWithDeadline(
        doFetch,
        `${STRIPE_API_BASE}/account`,
        { method: 'GET', headers: { Authorization: `Bearer ${accountKey}` } },
        STRIPE_TIMEOUT_MS,
        () => new Error('The Stripe request did not settle.'),
      );
      if (!response.ok) {
        if (response.status === 403) {
          return {
            ok: false,
            code: 'missing_permission',
            reason: STRIPE_MISSING_PERMISSION_COPY,
          };
        }
        return { ok: false, code: 'bad_key', reason: STRIPE_BAD_KEY_COPY };
      }
      const account = accountNameFrom((await response.json()) as StripeApiAccount);
      if (account === '') {
        return { ok: false, code: 'bad_key', reason: STRIPE_BAD_KEY_COPY };
      }
      // Charges read is the other half of D-1's required scopes; one
      // read-only call proves the key carries it.
      const charges = await fetchWithDeadline(
        doFetch,
        `${STRIPE_API_BASE}/charges?limit=1`,
        { method: 'GET', headers: { Authorization: `Bearer ${accountKey}` } },
        STRIPE_TIMEOUT_MS,
        () => new Error('The Stripe request did not settle.'),
      );
      if (!charges.ok) return { ok: false, code: 'bad_key', reason: STRIPE_BAD_KEY_COPY };
      return { ok: true, accountMode: 'test', accountName: account };
    } catch {
      // A network failure is not a refusal: the key was never proven bad.
      return { ok: false, code: 'unreachable', reason: STRIPE_BAD_KEY_COPY };
    }
  }

  async function getCustomerSnapshot(customerId: string): Promise<CustomerBillingSnapshot | null> {
    // No stored key is no connection, not an empty account: the fault
    // surfaces instead of a snapshot that looks answered but is blank.
    if (!options.accountKey) {
      throw new Error(NO_KEY_WORDS);
    }
    const key = options.accountKey;
    // Three independent list reads (D-4: on demand, nothing persisted), each
    // deadline-bounded like every Stripe await.
    const [charges, subscriptions, invoices] = await Promise.all([
      getStripeJson<{ data?: StripeApiCharge[] }>('/charges?limit=10', key),
      getStripeJson<{ data?: StripeApiSubscription[] }>(`/subscriptions?limit=${LIST_LIMIT}`, key),
      getStripeJson<{ data?: StripeApiInvoice[] }>(`/invoices?limit=${LIST_LIMIT}`, key),
    ]);
    return {
      customerId,
      charges: chargesFrom(charges.data ?? []),
      subscriptions: subscriptionsFrom(subscriptions.data ?? []),
      invoices: invoicesFrom(invoices.data ?? []),
    };
  }

  async function createRefund(request: RefundRequest): Promise<RefundOutcome> {
    // Test mode only, ever (W-54): the stored key is refused with the exact
    // connect copy, before any request leaves. No stored key is no
    // connection — an outcome, never a thrown error on the money path.
    const storedKey = options.accountKey;
    if (!storedKey) {
      return { ok: false, code: 'key_refused', reason: NO_KEY_WORDS };
    }
    const shape = classifyStripeKey(storedKey);
    if (shape === 'live') {
      return { ok: false, code: 'key_refused', reason: STRIPE_LIVE_ACCOUNT_COPY };
    }
    if (shape === 'secret_test') {
      return { ok: false, code: 'key_refused', reason: STRIPE_SECRET_KEY_COPY };
    }
    if (shape !== 'restricted_test') {
      return { ok: false, code: 'key_refused', reason: NO_KEY_WORDS };
    }
    const key = storedKey;
    try {
      // The refusal order mirrors the scripted double exactly: the charge's
      // existence first, then the person's approval, then the cap, then the
      // charge's own amount.
      let charge: StripeApiCharge;
      try {
        charge = await getStripeJson<StripeApiCharge>(
          `/charges/${encodeURIComponent(request.chargeId)}`,
          key,
        );
      } catch (error) {
        // A missing charge is the double's unknown_charge refusal; any
        // other read failure rides to the catch below as refund_failed.
        if (error instanceof StripeReadError && error.status === 404) {
          return {
            ok: false,
            code: 'unknown_charge',
            reason: `No charge has id ${request.chargeId}.`,
          };
        }
        throw error;
      }
      if (typeof charge.id !== 'string') {
        return {
          ok: false,
          code: 'unknown_charge',
          reason: `No charge has id ${request.chargeId}.`,
        };
      }
      if (request.approvedBy === null) {
        return {
          ok: false,
          code: 'not_approved',
          reason: 'A person must approve a refund first.',
        };
      }
      if (request.amountUsd > STRIPE_REFUND_CAP_USD) {
        return {
          ok: false,
          code: 'over_cap',
          reason: `The Stripe connector allows refunds up to $${STRIPE_REFUND_CAP_USD}.`,
        };
      }
      const chargeUsd = centsToUsd(charge.amount);
      if (request.amountUsd > chargeUsd) {
        return {
          ok: false,
          code: 'over_charge',
          reason: `The charge is $${chargeUsd}; a refund cannot exceed it.`,
        };
      }
      const response = await fetchWithDeadline(
        doFetch,
        `${STRIPE_API_BASE}/refunds`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({
            charge_id: request.chargeId,
            amount: String(Math.round(request.amountUsd * 100)),
          }).toString(),
        },
        STRIPE_TIMEOUT_MS,
        () => new Error('The Stripe request did not settle.'),
      );
      if (!response.ok) {
        // Stripe's own words ride back to the person, so a refused refund
        // says why instead of vanishing into the sweep (D-2's false-success
        // is never reachable here: a failed call answers an outcome).
        const body = (await response.json().catch(() => undefined)) as
          { error?: { message?: string } } | undefined;
        const detail = body?.error?.message;
        return {
          ok: false,
          code: 'refund_failed',
          reason: detail
            ? `Stripe did not refund: ${detail}`
            : `Stripe did not refund (HTTP ${response.status}).`,
        };
      }
      const refund = (await response.json()) as StripeApiRefund;
      return { ok: true, refundId: refund.id ?? request.chargeId };
    } catch (error) {
      return {
        ok: false,
        code: 'refund_failed',
        reason: error instanceof Error ? error.message : 'The Stripe request did not settle.',
      };
    }
  }

  return {
    connect,
    getCustomerSnapshot,
    createRefund,
  };
}
