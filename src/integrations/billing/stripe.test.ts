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
  customersRetrieve: vi.fn(),
  customersUpdate: vi.fn(),
  customersSearch: vi.fn(),
}));

vi.mock('stripe', () => ({
  default: class {
    static webhooks = { constructEvent: () => ({}) };
    checkout = {
      sessions: { create: fakes.sessionsCreate, retrieve: fakes.sessionsRetrieve },
    };
    customers = {
      retrieve: fakes.customersRetrieve,
      update: fakes.customersUpdate,
      search: fakes.customersSearch,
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
    expect(request.line_items).toEqual([
      { price: FLOCK_TEST_PRICE_ID, quantity: 5 },
    ]);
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
