import { describe, expect, it } from 'vitest';

import {
  WEBHOOK_EVENTS,
  WEBHOOK_PATH,
  planWebhookRegistration,
  runWebhookRegistration,
  type StripeWebhookApi,
} from './webhook-setup';

const TARGET = {
  baseUrl: 'https://pigeon-preview.vercel.app',
  secretKey: 'sk_test_double',
};

function fakeApi(): StripeWebhookApi & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    async createWebhookEndpoint(input) {
      calls.push(`create:${input.url}:${input.events.join('|')}`);
      return { endpointId: 'we_double_1', url: input.url, events: input.events };
    },
    async deleteWebhookEndpoint(endpointId) {
      calls.push(`delete:${endpointId}`);
    },
  };
}

describe('the Stripe webhook setup script (decision 0006)', () => {
  it('plans a registration for the current environment with dry-run', () => {
    const plan = planWebhookRegistration(TARGET, { dryRun: true });
    expect(plan.action).toBe('register');
    expect(plan.dryRun).toBe(true);
    expect(plan.endpoint.url).toBe(`https://pigeon-preview.vercel.app${WEBHOOK_PATH}`);
    expect(plan.endpoint.events).toEqual([...WEBHOOK_EVENTS]);
    expect(plan.steps.some((step) => step.includes('Dry run'))).toBe(true);
  });

  it('registers the endpoint and reports its id', async () => {
    const api = fakeApi();
    const plan = await runWebhookRegistration(TARGET, api);
    expect(plan.dryRun).toBe(false);
    expect(plan.endpoint.endpointId).toBe('we_double_1');
    expect(api.calls).toEqual([
      `create:${plan.endpoint.url}:${WEBHOOK_EVENTS.join('|')}`,
    ]);
    expect(plan.steps.some((step) => step.includes('we_double_1'))).toBe(true);
  });

  it('removes the endpoint on teardown', async () => {
    const api = fakeApi();
    const plan = await runWebhookRegistration(TARGET, api, {
      teardown: true,
      endpointId: 'we_double_1',
    });
    expect(plan.action).toBe('teardown');
    expect(api.calls).toEqual(['delete:we_double_1']);
  });

  it('refuses a teardown without the endpoint id', async () => {
    const api = fakeApi();
    await expect(runWebhookRegistration(TARGET, api, { teardown: true })).rejects.toThrow(
      'endpoint id',
    );
    expect(api.calls).toEqual([]);
  });

  it('refuses a live Stripe key', () => {
    expect(() =>
      planWebhookRegistration({ ...TARGET, secretKey: 'sk_live_abc123' }),
    ).toThrow('live Stripe key');
  });
});
