/**
 * Stripe webhook plumbing (decision 0006, AGENTS.md principle 8): register
 * Pigeon's billing webhook endpoint for the current environment — never a
 * dashboard click. The real script calls Stripe's API with the test key;
 * this module is the pure core the script and its test share.
 *
 * Usage (after the real adapter lands):
 *   tsx scripts/stripe/setup-webhook.ts            # register
 *   tsx scripts/stripe/setup-webhook.ts --dry-run  # print what it would do
 *   tsx scripts/stripe/setup-webhook.ts --teardown # remove the endpoint
 */
import type { BillingEventType } from '@/core/billing/webhook-events';

export const WEBHOOK_PATH = '/api/webhooks/stripe';

/** The events the endpoint subscribes to (decision 0006). */
export const WEBHOOK_EVENTS: BillingEventType[] = [
  'checkout.session.completed',
  'invoice.paid',
  'invoice.payment_failed',
  'customer.subscription.updated',
  'customer.subscription.deleted',
];

export interface WebhookTarget {
  /** The environment's base URL, e.g. https://pigeon.vercel.app. */
  baseUrl: string;
  /** The Stripe secret key for the environment; must be test mode. */
  secretKey: string;
}

export interface WebhookEndpointPlan {
  url: string;
  events: string[];
  /** The endpoint id Stripe returned, when known. */
  endpointId?: string;
}

export interface WebhookPlanResult {
  action: 'register' | 'teardown';
  dryRun: boolean;
  endpoint: WebhookEndpointPlan;
  /** The lines the script prints, so the test pins the output. */
  steps: string[];
}

/** A live Stripe key never reaches this script (W-77, env guards). */
function assertTestKey(secretKey: string): void {
  if (secretKey.startsWith('sk_live_')) {
    throw new Error('Refusing to register a webhook with a live Stripe key.');
  }
}

export function planWebhookRegistration(
  target: WebhookTarget,
  options: { dryRun?: boolean; teardown?: boolean } = {},
): WebhookPlanResult {
  assertTestKey(target.secretKey);
  const url = `${target.baseUrl.replace(/\/$/, '')}${WEBHOOK_PATH}`;
  const action = options.teardown ? 'teardown' : 'register';
  const steps: string[] = [];
  if (action === 'register') {
    steps.push(`Registering Stripe webhook endpoint ${url}`);
    steps.push(`Subscribing to: ${WEBHOOK_EVENTS.join(', ')}`);
    steps.push('Storing the signing secret as STRIPE_WEBHOOK_SECRET for this environment');
  } else {
    steps.push(`Removing the Stripe webhook endpoint ${url}`);
  }
  if (options.dryRun) {
    steps.push('Dry run: nothing was changed.');
  }
  return { action, dryRun: options.dryRun ?? false, endpoint: { url, events: [...WEBHOOK_EVENTS] }, steps };
}

/** The registration Stripe's API would perform, as the script's shape. */
export interface RegisteredEndpoint {
  endpointId: string;
  url: string;
  events: string[];
}

export interface StripeWebhookApi {
  createWebhookEndpoint(input: {
    url: string;
    events: string[];
  }): Promise<RegisteredEndpoint>;
  deleteWebhookEndpoint(endpointId: string): Promise<void>;
}

/**
 * Runs the plan against Stripe's API. In a dry run nothing is called; the
 * printed steps are the whole effect. The real adapter supplies the API.
 */
export async function runWebhookRegistration(
  target: WebhookTarget,
  api: StripeWebhookApi,
  options: { dryRun?: boolean; teardown?: boolean } = {},
): Promise<WebhookPlanResult> {
  const plan = planWebhookRegistration(target, options);
  if (plan.dryRun) return plan;
  if (plan.action === 'register') {
    const endpoint = await api.createWebhookEndpoint({
      url: plan.endpoint.url,
      events: plan.endpoint.events,
    });
    plan.endpoint.endpointId = endpoint.endpointId;
    plan.steps.push(`Registered endpoint ${endpoint.endpointId}`);
  } else {
    if (!plan.endpoint.endpointId) {
      throw new Error('Teardown needs the endpoint id to remove.');
    }
    await api.deleteWebhookEndpoint(plan.endpoint.endpointId);
    plan.steps.push(`Removed endpoint ${plan.endpoint.endpointId}`);
  }
  return plan;
}
