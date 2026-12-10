import { describe, expect, it } from 'vitest';
import type { CustomerBillingSnapshot } from '@/integrations/stripe/types';
import { STRIPE_REFUND_CAP_USD } from '@/integrations/stripe/types';
import { STRIPE_BAD_KEY_COPY, STRIPE_SECRET_KEY_COPY } from '@/integrations/stripe/keys';
import { createStripeDouble, type StripeCustomerFixture, type StripeRefund } from './stripe-double';

const customer: StripeCustomerFixture = {
  customerId: 'cus_nell',
  charges: [
    { id: 'ch_1', amountUsd: 450, status: 'succeeded', description: 'Flock seat, December' },
    { id: 'ch_2', amountUsd: 25, status: 'succeeded' },
  ],
  subscriptions: [{ id: 'sub_1', planName: 'Flock', status: 'active' }],
  invoices: [{ id: 'in_1', number: 'BS-0001', totalUsd: 450, status: 'paid' }],
};

const stripe = () => createStripeDouble({ customers: [customer] });

describe('the Stripe double', () => {
  it('starts on a test account and stays there', () => {
    expect(stripe().accountKey).toBe('sk_test_birdseed');
  });

  it('refuses to be created with a live key', () => {
    expect(() => createStripeDouble({ accountKey: 'sk_live_abc123' })).toThrow(/test key/);
  });

  it('connects a test account', async () => {
    // A restricted test key is the only key Pigeon accepts (W-54), the same
    // shape the real adapter requires.
    await expect(stripe().connect('rk_test_newkey')).resolves.toEqual({
      ok: true,
      accountMode: 'test',
      accountName: 'Bird Seed',
    });
  });

  it("refuses a secret test key with the real adapter's copy", async () => {
    await expect(stripe().connect('sk_test_newkey')).resolves.toEqual({
      ok: false,
      code: 'secret_key',
      reason: STRIPE_SECRET_KEY_COPY,
    });
  });

  it('refuses an empty or unknown-shaped key like the real adapter', async () => {
    for (const key of ['', 'garbage', 'pk_test_abc123']) {
      await expect(stripe().connect(key)).resolves.toEqual({
        ok: false,
        code: 'bad_key',
        reason: STRIPE_BAD_KEY_COPY,
      });
    }
  });

  it('refuses a live account with the W-54 copy', async () => {
    const result = await stripe().connect('sk_live_abc123');
    expect(result).toEqual({
      ok: false,
      code: 'live_account',
      reason: 'That Stripe account is live. Connect a test account.',
    });
    await expect(stripe().connect('pk_live_abc123')).resolves.toMatchObject({
      ok: false,
      code: 'live_account',
    });
  });

  it('reads a customer snapshot; an unknown customer reads null (W-54 scope)', async () => {
    const snapshot: CustomerBillingSnapshot | null = await stripe().getCustomerSnapshot('cus_nell');
    expect(snapshot?.customerId).toBe('cus_nell');
    expect(snapshot?.charges[0]).toMatchObject({ id: 'ch_1', amountUsd: 450 });
    expect(snapshot?.subscriptions[0]).toMatchObject({ planName: 'Flock', status: 'active' });
    expect(snapshot?.invoices[0]).toMatchObject({ number: 'BS-0001' });
    await expect(stripe().getCustomerSnapshot('cus_unknown')).resolves.toBeNull();
  });

  it('refunds an approved amount within the charge', async () => {
    const s = stripe();
    const outcome = await s.createRefund({
      chargeId: 'ch_2',
      amountUsd: 25,
      approvedBy: 'Wren',
    });
    expect(outcome).toEqual({ ok: true, refundId: 're_1' });
    expect(s.refunds satisfies readonly StripeRefund[]).toHaveLength(1);
  });

  it('refuses a refund above the $200 cap (W-29)', async () => {
    const outcome = await stripe().createRefund({
      chargeId: 'ch_1',
      amountUsd: STRIPE_REFUND_CAP_USD + 1,
      approvedBy: 'Wren',
    });
    expect(outcome).toEqual({
      ok: false,
      code: 'over_cap',
      reason: 'The Stripe connector allows refunds up to $200.',
    });
  });

  it('refuses a refund nobody approved (W-29: never without a person)', async () => {
    const outcome = await stripe().createRefund({
      chargeId: 'ch_2',
      amountUsd: 10,
      approvedBy: null,
    });
    expect(outcome).toMatchObject({ ok: false, code: 'not_approved' });
  });

  it('refuses a refund larger than the charge and one on an unknown charge', async () => {
    await expect(
      stripe().createRefund({ chargeId: 'ch_2', amountUsd: 30, approvedBy: 'Wren' }),
    ).resolves.toMatchObject({ ok: false, code: 'over_charge' });
    await expect(
      stripe().createRefund({ chargeId: 'ch_nope', amountUsd: 10, approvedBy: 'Wren' }),
    ).resolves.toMatchObject({ ok: false, code: 'unknown_charge' });
  });

  it('arms the failure switches for checkers', async () => {
    const s = stripe();
    s.switches.failWith('refused');
    await expect(
      s.createRefund({ chargeId: 'ch_2', amountUsd: 10, approvedBy: 'Wren' }),
    ).rejects.toMatchObject({ fault: { kind: 'refused' } });
    expect(s.refunds).toHaveLength(0);

    s.switches.revoke();
    await expect(s.getCustomerSnapshot('cus_nell')).rejects.toMatchObject({
      fault: { kind: 'revoked' },
    });
  });
});
