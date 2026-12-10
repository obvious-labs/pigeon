import { describe, expect, it } from 'vitest';

import { createStripeRealConnector } from './real';
import {
  STRIPE_BAD_KEY_COPY,
  STRIPE_LIVE_ACCOUNT_COPY,
  STRIPE_MISSING_PERMISSION_COPY,
  STRIPE_SECRET_KEY_COPY,
} from './keys';

/**
 * The real Stripe adapter (OD-15 Package A). Offline by the repo's
 * integration rule: a recording fetch double answers each endpoint, and the
 * tests assert on the requests the adapter actually sent — the account read
 * that names the account (D-1), the three snapshot list reads (D-4), and the
 * refund's refusal order mirroring the scripted double word for word.
 */

const KEY = 'rk_test_123';

/** A fetch double that records every request and answers per URL. */
function recordingFetch(
  respond: (request: { url: string; init: RequestInit }) => { status: number; body: unknown },
): { fetchImpl: typeof fetch; requests: Array<{ url: string; init: RequestInit }> } {
  const requests: Array<{ url: string; init: RequestInit }> = [];
  const fetchImpl = (async (url: string | URL, init?: RequestInit) => {
    const record = { url: String(url), init: (init ?? {}) as RequestInit };
    requests.push(record);
    const answer = respond(record);
    return new Response(JSON.stringify(answer.body), {
      status: answer.status,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
  return { fetchImpl, requests };
}

function okAccount() {
  return {
    id: 'acct_123',
    settings: { dashboard: { display_name: "Fiona's Test Account" } },
  };
}

describe('connect (D-1: the account name)', () => {
  it('fetches the account name off GET /v1/account and surfaces it', async () => {
    const { fetchImpl, requests } = recordingFetch(({ url }) => {
      if (url.endsWith('/v1/account')) return { status: 200, body: okAccount() };
      return { status: 200, body: { data: [] } };
    });
    const stripe = createStripeRealConnector({ fetchImpl });
    await expect(stripe.connect(KEY)).resolves.toEqual({
      ok: true,
      accountMode: 'test',
      accountName: "Fiona's Test Account",
    });
    // Both required scopes are probed: the account read names the account,
    // the one-charge read proves Charges read (D-1).
    expect(requests.map((request) => new URL(request.url).pathname)).toEqual([
      '/v1/account',
      '/v1/charges',
    ]);
  });

  it('falls back to the business profile name, then the account id — never blank', async () => {
    const { fetchImpl } = recordingFetch(({ url }) => {
      if (url.endsWith('/v1/account')) {
        return { status: 200, body: { id: 'acct_123', business_profile: { name: 'Bird Seed' } } };
      }
      return { status: 200, body: { data: [] } };
    });
    const stripe = createStripeRealConnector({ fetchImpl });
    await expect(stripe.connect(KEY)).resolves.toMatchObject({ accountName: 'Bird Seed' });
  });

  it('fails a key without Accounts read with the honest words (D-1)', async () => {
    const { fetchImpl, requests } = recordingFetch(({ url }) => {
      if (url.endsWith('/v1/account')) {
        return {
          status: 403,
          body: { error: { code: 'more_permissions_required' } },
        };
      }
      throw new Error('no request should follow a refused account read');
    });
    const stripe = createStripeRealConnector({ fetchImpl });
    await expect(stripe.connect(KEY)).resolves.toEqual({
      ok: false,
      code: 'missing_permission',
      reason: STRIPE_MISSING_PERMISSION_COPY,
    });
    expect(requests).toHaveLength(1);
  });

  it('fails a key whose charges read is refused (D-1 requires Charges read)', async () => {
    const { fetchImpl } = recordingFetch(({ url }) => {
      if (url.endsWith('/v1/account')) return { status: 200, body: okAccount() };
      return { status: 401, body: { error: { message: 'Expired API Key' } } };
    });
    const stripe = createStripeRealConnector({ fetchImpl });
    await expect(stripe.connect(KEY)).resolves.toEqual({
      ok: false,
      code: 'bad_key',
      reason: STRIPE_BAD_KEY_COPY,
    });
  });

  it('still refuses live, secret and unknown-shaped keys before any request', async () => {
    const { fetchImpl, requests } = recordingFetch(() => {
      throw new Error('a refused key shape must never reach the API');
    });
    const stripe = createStripeRealConnector({ fetchImpl });
    await expect(stripe.connect('rk_live_abc')).resolves.toEqual({
      ok: false,
      code: 'live_account',
      reason: STRIPE_LIVE_ACCOUNT_COPY,
    });
    await expect(stripe.connect('sk_test_abc')).resolves.toEqual({
      ok: false,
      code: 'secret_key',
      reason: STRIPE_SECRET_KEY_COPY,
    });
    await expect(stripe.connect('garbage')).resolves.toEqual({
      ok: false,
      code: 'bad_key',
      reason: STRIPE_BAD_KEY_COPY,
    });
    expect(requests).toEqual([]);
  });

  it('answers unreachable on a network failure, not a refusal', async () => {
    const stripe = createStripeRealConnector({
      fetchImpl: (() => Promise.reject(new Error('offline'))) as typeof fetch,
    });
    await expect(stripe.connect(KEY)).resolves.toEqual({
      ok: false,
      code: 'unreachable',
      reason: STRIPE_BAD_KEY_COPY,
    });
  });
});

describe('getCustomerSnapshot (D-4: on demand, no persistence)', () => {
  it("returns the account's charges, subscriptions and invoices", async () => {
    const { fetchImpl, requests } = recordingFetch(({ url }) => {
      if (url.includes('/v1/charges')) {
        return {
          status: 200,
          body: {
            data: [
              { id: 'ch_1', amount: 2900, status: 'succeeded', description: 'Flock monthly' },
              { id: 'ch_2', amount: 2900, status: 'succeeded', refunded: true },
              { id: 'ch_3', amount: 1000, status: 'failed' },
              { id: 'ch_4', amount: 1000, status: 'pending' },
            ],
          },
        };
      }
      if (url.includes('/v1/subscriptions')) {
        return {
          status: 200,
          body: {
            data: [
              {
                id: 'sub_1',
                status: 'active',
                items: { data: [{ plan: { nickname: 'Flock monthly' } }] },
              },
              {
                id: 'sub_2',
                status: 'trialing',
                items: { data: [{ price: { nickname: null, id: 'price_1Uk' } }] },
              },
              { id: 'sub_3', status: 'past_due', items: { data: [{ plan: { nickname: 'x' } }] } },
            ],
          },
        };
      }
      return {
        status: 200,
        body: {
          data: [
            { id: 'in_1', number: 'BS-0001', total: 2900, status: 'paid' },
            { id: 'in_2', number: 'BS-0002', total: 2900, status: 'draft' },
          ],
        },
      };
    });
    const stripe = createStripeRealConnector({ fetchImpl, accountKey: KEY });
    const snapshot = await stripe.getCustomerSnapshot('cus_nell');
    expect(snapshot).toEqual({
      customerId: 'cus_nell',
      charges: [
        { id: 'ch_1', amountUsd: 29, status: 'succeeded', description: 'Flock monthly' },
        { id: 'ch_2', amountUsd: 29, status: 'refunded' },
        { id: 'ch_3', amountUsd: 10, status: 'failed' },
      ],
      subscriptions: [
        { id: 'sub_1', planName: 'Flock monthly', status: 'active' },
        { id: 'sub_2', planName: 'price_1Uk', status: 'trialing' },
      ],
      invoices: [{ id: 'in_1', number: 'BS-0001', totalUsd: 29, status: 'paid' }],
    });
    // The three list reads carry the stored key and nothing else leaves.
    expect(requests.map((request) => new URL(request.url).pathname)).toEqual([
      '/v1/charges',
      '/v1/subscriptions',
      '/v1/invoices',
    ]);
    for (const request of requests) {
      expect(request.init.method).toBe('GET');
      expect(request.init.headers).toMatchObject({ Authorization: `Bearer ${KEY}` });
    }
  });

  it('throws honestly when a list read is refused', async () => {
    const { fetchImpl } = recordingFetch(({ url }) => {
      if (url.includes('/v1/charges')) return { status: 200, body: { data: [] } };
      if (url.includes('/v1/subscriptions')) return { status: 403, body: {} };
      throw new Error('should not reach invoices');
    });
    const stripe = createStripeRealConnector({ fetchImpl, accountKey: KEY });
    await expect(stripe.getCustomerSnapshot('cus_nell')).rejects.toThrow(
      /refused the read of \/subscriptions/,
    );
  });

  it('throws when the connector holds no key — no blank snapshot', async () => {
    const { fetchImpl, requests } = recordingFetch(() => {
      throw new Error('no request should leave without a key');
    });
    const stripe = createStripeRealConnector({ fetchImpl });
    await expect(stripe.getCustomerSnapshot('cus_nell')).rejects.toThrow(/no key recorded/);
    expect(requests).toEqual([]);
  });
});

describe("createRefund (mirrors the double's refusal order and words)", () => {
  const chargeBody = { id: 'ch_1', amount: 5000, status: 'succeeded' };

  it('refuses a live stored key with the W-54 copy before any request', async () => {
    const { fetchImpl, requests } = recordingFetch(() => {
      throw new Error('a live key must never reach the API');
    });
    const stripe = createStripeRealConnector({ fetchImpl, accountKey: 'rk_live_abc' });
    await expect(
      stripe.createRefund({ chargeId: 'ch_1', amountUsd: 10, approvedBy: 'user_1' }),
    ).resolves.toEqual({ ok: false, code: 'key_refused', reason: STRIPE_LIVE_ACCOUNT_COPY });
    expect(requests).toEqual([]);
  });

  it('refuses a secret stored key with the W-54 copy before any request', async () => {
    const { fetchImpl, requests } = recordingFetch(() => {
      throw new Error('a secret key must never reach the API');
    });
    const stripe = createStripeRealConnector({ fetchImpl, accountKey: 'sk_test_abc' });
    await expect(
      stripe.createRefund({ chargeId: 'ch_1', amountUsd: 10, approvedBy: 'user_1' }),
    ).resolves.toEqual({ ok: false, code: 'key_refused', reason: STRIPE_SECRET_KEY_COPY });
    expect(requests).toEqual([]);
  });

  it('refuses a refund when no key is stored', async () => {
    const { fetchImpl, requests } = recordingFetch(() => {
      throw new Error('no request should leave without a key');
    });
    const stripe = createStripeRealConnector({ fetchImpl });
    await expect(
      stripe.createRefund({ chargeId: 'ch_1', amountUsd: 10, approvedBy: 'user_1' }),
    ).resolves.toMatchObject({ ok: false, code: 'key_refused' });
    expect(requests).toEqual([]);
  });

  it("answers unknown_charge before approval, mirroring the double's order", async () => {
    const { fetchImpl, requests } = recordingFetch(({ url }) => {
      if (url.includes('/v1/charges/ch_missing')) return { status: 404, body: {} };
      throw new Error(`unexpected call to ${url}`);
    });
    const stripe = createStripeRealConnector({ fetchImpl, accountKey: KEY });
    await expect(
      stripe.createRefund({ chargeId: 'ch_missing', amountUsd: 10, approvedBy: null }),
    ).resolves.toEqual({
      ok: false,
      code: 'unknown_charge',
      reason: 'No charge has id ch_missing.',
    });
    // The charge read happened; nothing followed it — approval is checked
    // after the charge's existence, the double's exact order.
    expect(requests).toHaveLength(1);
  });

  it("refuses an unapproved refund with the double's words", async () => {
    const { fetchImpl, requests } = recordingFetch(({ url }) => {
      if (url.includes('/v1/charges/ch_1')) return { status: 200, body: chargeBody };
      throw new Error('no refund POST should follow a refusal');
    });
    const stripe = createStripeRealConnector({ fetchImpl, accountKey: KEY });
    await expect(
      stripe.createRefund({ chargeId: 'ch_1', amountUsd: 10, approvedBy: null }),
    ).resolves.toEqual({
      ok: false,
      code: 'not_approved',
      reason: 'A person must approve a refund first.',
    });
    expect(requests).toHaveLength(1);
  });

  it("refuses over the $200 cap with the double's words", async () => {
    const { fetchImpl, requests } = recordingFetch(({ url }) => {
      if (url.includes('/v1/charges/ch_1')) {
        return { status: 200, body: { ...chargeBody, amount: 50000 } };
      }
      throw new Error('no refund POST should follow a refusal');
    });
    const stripe = createStripeRealConnector({ fetchImpl, accountKey: KEY });
    await expect(
      stripe.createRefund({ chargeId: 'ch_1', amountUsd: 200.01, approvedBy: 'user_1' }),
    ).resolves.toEqual({
      ok: false,
      code: 'over_cap',
      reason: 'The Stripe connector allows refunds up to $200.',
    });
    expect(requests).toHaveLength(1);
  });

  it("refuses above the charge's own amount with the double's words", async () => {
    const { fetchImpl, requests } = recordingFetch(({ url }) => {
      if (url.includes('/v1/charges/ch_1')) return { status: 200, body: chargeBody };
      throw new Error('no refund POST should follow a refusal');
    });
    const stripe = createStripeRealConnector({ fetchImpl, accountKey: KEY });
    await expect(
      stripe.createRefund({ chargeId: 'ch_1', amountUsd: 60, approvedBy: 'user_1' }),
    ).resolves.toEqual({
      ok: false,
      code: 'over_charge',
      reason: 'The charge is $50; a refund cannot exceed it.',
    });
    expect(requests).toHaveLength(1);
  });

  it('executes the refund at the cap boundary and reports the refund id', async () => {
    const { fetchImpl, requests } = recordingFetch(({ url, init }) => {
      if (url.includes('/v1/charges/ch_1')) {
        return { status: 200, body: { ...chargeBody, amount: 20000 } };
      }
      if (url.endsWith('/v1/refunds')) {
        expect(init.method).toBe('POST');
        expect(init.body).toBe('charge_id=ch_1&amount=20000');
        return { status: 200, body: { id: 're_9' } };
      }
      throw new Error(`unexpected call to ${url}`);
    });
    const stripe = createStripeRealConnector({ fetchImpl, accountKey: KEY });
    await expect(
      stripe.createRefund({ chargeId: 'ch_1', amountUsd: 200, approvedBy: 'user_1' }),
    ).resolves.toEqual({ ok: true, refundId: 're_9' });
    expect(requests).toHaveLength(2);
  });

  it("answers refund_failed with Stripe's words when the refund is refused", async () => {
    const { fetchImpl, requests } = recordingFetch(({ url }) => {
      if (url.includes('/v1/charges/ch_1')) return { status: 200, body: chargeBody };
      return {
        status: 402,
        body: { error: { message: 'Charge has already been refunded.' } },
      };
    });
    const stripe = createStripeRealConnector({ fetchImpl, accountKey: KEY });
    await expect(
      stripe.createRefund({ chargeId: 'ch_1', amountUsd: 10, approvedBy: 'user_1' }),
    ).resolves.toEqual({
      ok: false,
      code: 'refund_failed',
      reason: 'Stripe did not refund: Charge has already been refunded.',
    });
    expect(requests).toHaveLength(2);
  });

  it('answers refund_failed when the network call never settles', async () => {
    const stripe = createStripeRealConnector({
      fetchImpl: (() => Promise.reject(new Error('offline'))) as typeof fetch,
      accountKey: KEY,
    });
    await expect(
      stripe.createRefund({ chargeId: 'ch_1', amountUsd: 10, approvedBy: 'user_1' }),
    ).resolves.toMatchObject({ ok: false, code: 'refund_failed' });
  });
});
