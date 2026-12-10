/**
 * The payment-retry expiry (W-74, decision 0007): Vercel cron runs it
 * daily at 06:00 UTC and the state machine decides whose 14-day retry
 * window has closed; a checker runs it on demand with the environment's
 * CRON_SECRET as a bearer token (decision 0007: every schedule has an
 * off-production on-demand trigger).
 */
import { defaultBillingConnector } from '@/core/billing/connector';
import { expirePaymentRetries } from '@/core/billing/schedules';
import { getDb } from '@/db/index';
import { cronGuard } from '../authorize';

export async function GET(request: Request): Promise<Response> {
  const denied = cronGuard(request);
  if (denied) return denied;
  const { billing } = await defaultBillingConnector();
  return Response.json(await expirePaymentRetries(getDb(), billing));
}
