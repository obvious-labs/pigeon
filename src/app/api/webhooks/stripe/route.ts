/**
 * Stripe's webhook endpoint for Pigeon's own billing (decision 0006):
 * verifies the delivery's signature before trusting anything in it, then
 * applies the event through the billing domain. The checkout completion
 * and the /billing return path apply the same state idempotently, so the
 * page finishing first only means the webhook finds the work done.
 *
 * Stripe test mode only (decision 0006): the endpoint accepts test-mode
 * deliveries and a live-mode account is refused at the env boundary.
 */
import { defaultBillingConnector } from '@/core/billing/connector';
import { applyStripeWebhook, isStripeSignatureError } from '@/core/billing/webhook-events';
import { getDb } from '@/db/index';
import { getEnv } from '@/env';

// Signature verification uses node's crypto: never the edge runtime.
export const runtime = 'nodejs';

export async function POST(request: Request): Promise<Response> {
  const signature = request.headers.get('stripe-signature');
  if (!signature) {
    return Response.json({ error: 'Missing stripe-signature header' }, { status: 400 });
  }
  const payload = await request.text();
  try {
    // The route owns the env read (the mapper takes the secret, so tests
    // can supply their own); an unset secret refuses every delivery —
    // nothing is applied unverified.
    const secret = getEnv().stripeWebhookSecret;
    if (!secret) {
      throw new Error('STRIPE_WEBHOOK_SECRET is not set; refusing an unverified billing webhook.');
    }
    const { billing } = await defaultBillingConnector();
    const applied = await applyStripeWebhook(getDb(), billing, secret, payload, signature);
    return Response.json(applied);
  } catch (error) {
    // A bad signature (OD10-02): 400 — Stripe does not retry what nobody
    // signed, and nothing was applied.
    if (isStripeSignatureError(error)) {
      return Response.json({ error: 'Invalid stripe-signature' }, { status: 400 });
    }
    // Never swallow: log loudly and answer 500 so Stripe retries the
    // delivery — the event is not lost, only delayed.
    console.error('[billing] Stripe webhook failed:', error);
    return Response.json({ error: 'Webhook handler failed' }, { status: 500 });
  }
}
