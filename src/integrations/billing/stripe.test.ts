import { beforeEach, describe, expect, it, vi } from 'vitest';

import { formatUsd } from '@/core/shared/money';

import { createStripeBillingConnector, FLOCK_TEST_PRICE_ID } from './stripe';

/**
 * The Stripe SDK is mocked: the adapter is the unit under test, and its
 * contract with Stripe's payloads — not Stripe itself — is what the
 * reconciliations below pin.
 */
const fakes = vi.hoisted(() => ({
  sessionsCreate: vi.fn(),
  sessionsRetrieve: vi.fn(),
  paymentMethodsRetrieve: vi.fn(),
  customersRetrieve: vi.fn(),
  customersUpdate: vi.fn(),
  customersSearch: vi.fn(),
  invoicesList: vi.fn(),
  invoicesPay: vi.fn(),
  subscriptionsList: vi.fn(),
  subscriptionsCancel: vi.fn(),
  subscriptionsUpdate: vi.fn(),
  // The error classes the adapter catches by `instanceof` — the mock's own
  // classes stand in for Stripe.errors.
  StripeCardError: class extends Error {
    constructor(message: string) {
      super(message);
      this.name = 'StripeCardError';
    }
  },
  StripeInvalidRequestError: class extends Error {
    constructor(message: string) {
      super(message);
      this.name = 'StripeInvalidRequestError';
    }
  },
}));

vi.mock('stripe', () => ({
  default: class {
    static webhooks = { constructEvent: () => ({}) };
    static errors = {
      StripeCardError: fakes.StripeCardError,
      StripeInvalidRequestError: fakes.StripeInvalidRequestError,
    };
    checkout = {
      sessions: { create: fakes.sessionsCreate, retrieve: fakes.sessionsRetrieve },
    };
    customers = {
      retrieve: fakes.customersRetrieve,
      update: fakes.customersUpdate,
      search: fakes.customersSearch,
    };
    paymentMethods = { retrieve: fakes.paymentMethodsRetrieve };
    invoices = { list: fakes.invoicesList, pay: fakes.invoicesPay };
    subscriptions = {
      list: fakes.subscriptionsList,
      cancel: fakes.subscriptionsCancel,
      update: fakes.subscriptionsUpdate,
    };
  },
}));

describe('the documented checkout total', () => {
  it('carries the $ the type contract and the emulated double promise (W-77)', () => {
    // The Stripe adapter's display.total documents "$145.00" and the double
    // formats 5 seats through formatUsd; the real adapter's copy must match,
    // or preview and production show different text on the hosted page.
    expect(formatUsd(5 * 2900)).toBe('$145.00');
  });
});

describe('opening a card-change session (W-80)', () => {
  // Regression: the adapter opened the same subscription checkout for every
  // variant; a card change must ride setup mode, and Stripe's current API
  // version requires a currency on setup sessions that subscription
  // sessions take from their price.
  const adapter = createStripeBillingConnector('sk_test_reconcile');

  beforeEach(() => {
    vi.clearAllMocks();
    fakes.customersSearch.mockResolvedValue({
      data: [{ id: 'cus_change', deleted: false, invoice_settings: {} }],
    });
    fakes.sessionsCreate.mockResolvedValue({
      id: 'cs_new',
      url: 'https://checkout.stripe.test/c/pay',
    });
  });

  it('a card change opens a setup-mode session in usd with no line items', async () => {
    await adapter.createCheckoutSession({
      organizationId: 'org-1',
      ownerEmail: 'owner@birdseed.example',
      ownerName: 'Wren Castellanos',
      workspaceName: 'Bird Seed',
      seats: 5,
      returnUrl: 'http://localhost:3100/billing',
      isCardChange: true,
    });
    const request = fakes.sessionsCreate.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(request.mode).toBe('setup');
    expect(request.currency).toBe('usd');
    expect(request.line_items).toBeUndefined();
    expect(request.subscription_data).toBeUndefined();
  });

  it('a subscription checkout still carries its price instead of a currency', async () => {
    await adapter.createCheckoutSession({
      organizationId: 'org-1',
      ownerEmail: 'owner@birdseed.example',
      ownerName: 'Wren Castellanos',
      workspaceName: 'Bird Seed',
      seats: 5,
      returnUrl: 'http://localhost:3100/billing',
      isCardChange: false,
    });
    const request = fakes.sessionsCreate.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(request.mode).toBe('subscription');
    expect(request.currency).toBeUndefined();
    expect(request.line_items).toEqual([{ price: FLOCK_TEST_PRICE_ID, quantity: 5 }]);
  });
});

describe('reading a completed card-change session back (W-80)', () => {
  // Regression: setup-mode sessions (a card change) were never reconciled —
  // the adapter read the session back but never made the collected card the
  // customer's default, so Stripe kept charging the old card and the
  // Billing screen kept showing it.
  const adapter = createStripeBillingConnector('sk_test_reconcile');

  beforeEach(() => {
    vi.clearAllMocks();
    fakes.sessionsRetrieve.mockResolvedValue({
      id: 'cs_test_setup',
      status: 'complete',
      mode: 'setup',
      customer: 'cus_change',
      client_reference_id: 'org-1',
      metadata: { organizationId: 'org-1' },
      setup_intent: {
        id: 'seti_1',
        status: 'succeeded',
        payment_method: { id: 'pm_new', card: { brand: 'visa', last4: '8888' } },
      },
    });
    fakes.customersRetrieve.mockResolvedValue({
      id: 'cus_change',
      deleted: false,
      invoice_settings: { default_payment_method: null },
    });
  });

  it('a completed setup session makes its card the default and returns it', async () => {
    const checkout = await adapter.retrieveCheckoutSession('cs_test_setup');
    expect(checkout).toEqual({
      organizationId: 'org-1',
      card: { stripePaymentMethodId: 'pm_new', brand: 'visa', last4: '8888' },
      subscription: null,
      invoice: null,
    });
    expect(fakes.customersUpdate).toHaveBeenCalledWith('cus_change', {
      invoice_settings: { default_payment_method: 'pm_new' },
    });
  });

  it('a card already the default re-reads without writing', async () => {
    fakes.customersRetrieve.mockResolvedValue({
      id: 'cus_change',
      deleted: false,
      invoice_settings: { default_payment_method: 'pm_new' },
    });
    const checkout = await adapter.retrieveCheckoutSession('cs_test_setup');
    expect(checkout?.card).toMatchObject({ brand: 'visa', last4: '8888' });
    expect(fakes.customersUpdate).not.toHaveBeenCalled();
  });

  it('an incomplete setup session changes nothing and returns null', async () => {
    fakes.sessionsRetrieve.mockResolvedValue({
      id: 'cs_test_setup',
      status: 'open',
      mode: 'setup',
      metadata: { organizationId: 'org-1' },
    });
    expect(await adapter.retrieveCheckoutSession('cs_test_setup')).toBeNull();
    expect(fakes.customersUpdate).not.toHaveBeenCalled();
  });
});

describe('non-card payment methods (the T9 re-walk defect)', () => {
  // Regression: a Stripe Link checkout saves a Link-type payment method,
  // which carries no `card` digits. cardOf dropped it as null, so a
  // completed card change read back as "no checkout" — a silent return to
  // /billing with no card row and no error. The method is real and
  // chargeable; the adapter must record it honestly.
  const adapter = createStripeBillingConnector('sk_test_reconcile');

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('a Link default payment method reads back as Link with a masked last four', async () => {
    fakes.customersSearch.mockResolvedValue({
      data: [
        { id: 'cus_link', deleted: false, invoice_settings: { default_payment_method: 'pm_link' } },
      ],
    });
    fakes.paymentMethodsRetrieve.mockResolvedValue({
      id: 'pm_link',
      type: 'link',
      link: { email: 'owner@birdseed.example' },
    });
    expect(await adapter.getCardOnFile('org-1')).toEqual({
      stripePaymentMethodId: 'pm_link',
      brand: 'Link',
      last4: '····',
    });
  });

  it('a completed card change that collected a Link method is applied, not dropped', async () => {
    fakes.sessionsRetrieve.mockResolvedValue({
      id: 'cs_link_setup',
      status: 'complete',
      mode: 'setup',
      customer: 'cus_change',
      client_reference_id: 'org-1',
      metadata: { organizationId: 'org-1' },
      setup_intent: {
        id: 'seti_link',
        status: 'succeeded',
        payment_method: {
          id: 'pm_link',
          type: 'link',
          link: { email: 'owner@birdseed.example' },
        },
      },
    });
    fakes.customersRetrieve.mockResolvedValue({
      id: 'cus_change',
      deleted: false,
      invoice_settings: { default_payment_method: null },
    });
    const checkout = await adapter.retrieveCheckoutSession('cs_link_setup');
    expect(checkout?.card).toEqual({
      stripePaymentMethodId: 'pm_link',
      brand: 'Link',
      last4: '····',
    });
    expect(fakes.customersUpdate).toHaveBeenCalledWith('cus_change', {
      invoice_settings: { default_payment_method: 'pm_link' },
    });
  });

  it('a payment method type Pigeon cannot show fails visibly, naming the type', async () => {
    fakes.customersSearch.mockResolvedValue({
      data: [
        {
          id: 'cus_bank',
          deleted: false,
          invoice_settings: { default_payment_method: 'pm_bank' },
        },
      ],
    });
    fakes.paymentMethodsRetrieve.mockResolvedValue({
      id: 'pm_bank',
      type: 'us_bank_account',
      us_bank_account: { bank_name: 'Test Bank' },
    });
    await expect(adapter.getCardOnFile('org-1')).rejects.toThrow('us_bank_account');
  });
});

describe('retrying a failed payment (W-74, B-11)', () => {
  // Regression (B-11): the retry caught only StripeInvalidRequestError, so
  // a card decline — StripeCardError — rethrew and the domain never
  // recorded the failure it exists to record.
  const adapter = createStripeBillingConnector('sk_test_reconcile');

  const openInvoice = {
    id: 'in_open',
    amount_paid: 0,
    currency: 'usd',
    status: 'open',
    created: 1765291200,
    status_transitions: { paid_at: null },
    hosted_invoice_url: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    fakes.customersSearch.mockResolvedValue({
      data: [{ id: 'cus_retry', deleted: false, invoice_settings: {} }],
    });
    fakes.invoicesList.mockResolvedValue({ data: [openInvoice] });
  });

  it('a card decline is an outcome — paid false with the open invoice, not a crash', async () => {
    fakes.invoicesPay.mockRejectedValue(new fakes.StripeCardError('Your card was declined.'));
    const result = await adapter.retryPayment('org-1');
    expect(result.paid).toBe(false);
    expect(result.invoice?.stripeInvoiceId).toBe('in_open');
    expect(result.invoice?.status).toBe('open');
  });

  it('any other error is not an outcome — it propagates', async () => {
    fakes.invoicesPay.mockRejectedValue(new Error('connection reset'));
    await expect(adapter.retryPayment('org-1')).rejects.toThrow('connection reset');
  });
});

describe('canceling and re-quantifying the subscription (B-1, B-6)', () => {
  const adapter = createStripeBillingConnector('sk_test_reconcile');

  const liveSubscription = {
    id: 'sub_live',
    status: 'active',
    cancel_at: null,
    items: {
      data: [{ id: 'si_live', quantity: 3, current_period_end: 1799486400 }],
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    fakes.customersSearch.mockResolvedValue({
      data: [{ id: 'cus_live', deleted: false, invoice_settings: {} }],
    });
    fakes.subscriptionsList.mockResolvedValue({ data: [liveSubscription] });
  });

  it('cancelSubscription cancels now and reports the canceled state', async () => {
    fakes.subscriptionsCancel.mockResolvedValue({ ...liveSubscription, status: 'canceled' });
    const canceled = await adapter.cancelSubscription('org-1');
    expect(canceled?.status).toBe('canceled');
    expect(fakes.subscriptionsCancel).toHaveBeenCalledWith('sub_live');
  });

  it('cancelSubscription reports null when Stripe holds no live subscription', async () => {
    fakes.subscriptionsList.mockResolvedValue({ data: [] });
    expect(await adapter.cancelSubscription('org-1')).toBeNull();
    expect(fakes.subscriptionsCancel).not.toHaveBeenCalled();
  });

  it('updateQuantity sets the item quantity and returns the updated subscription', async () => {
    fakes.subscriptionsUpdate.mockResolvedValue(liveSubscription);
    const updated = await adapter.updateQuantity('org-1', 5);
    expect(updated?.seats).toBe(3);
    expect(fakes.subscriptionsUpdate).toHaveBeenCalledWith('sub_live', {
      items: [{ id: 'si_live', quantity: 5 }],
    });
  });

  it('updateQuantity reports null when Stripe holds no live subscription', async () => {
    fakes.subscriptionsList.mockResolvedValue({ data: [] });
    expect(await adapter.updateQuantity('org-1', 5)).toBeNull();
    expect(fakes.subscriptionsUpdate).not.toHaveBeenCalled();
  });
});
