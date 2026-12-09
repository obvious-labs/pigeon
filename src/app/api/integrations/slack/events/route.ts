/**
 * The Slack events route (C-11): Slack (or the checker, or a test)
 * delivers shared-channel messages here; intake turns each one into a
 * conversation for the workspace the channel belongs to. Thin edge: read
 * the body, verify the signature (the local sandbox may run without a
 * signing secret; every deployed environment refuses one), call one core
 * function, shape the response.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

import { getDb } from '@/db';
import { getEnv } from '@/env';
import { intakeSlackEvent } from '@/core/conversations/slack-intake';
import { autoJoinFlock, clusterHunches } from '@/core/flocks/service';

/** Slack's replay window: a signature older than this is refused. */
const SIGNATURE_MAX_AGE_SECONDS = 5 * 60;

/**
 * The signature Slack sends as `v0=<hmac-sha256>` over
 * `v0:<timestamp>:<body>`, keyed with the app's signing secret. Verified
 * in constant time; anything missing or stale fails.
 */
export function verifySlackSignature(
  signingSecret: string,
  headers: Headers,
  body: string,
  now: Date = new Date(),
): boolean {
  const header = headers.get('x-slack-signature');
  const timestamp = headers.get('x-slack-timestamp');
  if (!header || !timestamp) {
    return false;
  }
  const age = Math.abs(now.getTime() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > SIGNATURE_MAX_AGE_SECONDS) {
    return false;
  }
  const expected = createHmac('sha256', signingSecret)
    .update(`v0:${timestamp}:${body}`)
    .digest('hex');
  const provided = header.replace(/^v0=/, '');
  const expectedBytes = Buffer.from(expected, 'hex');
  const providedBytes = Buffer.from(provided, 'hex');
  if (expectedBytes.length !== providedBytes.length) {
    return false;
  }
  return timingSafeEqual(expectedBytes, providedBytes);
}

export async function POST(request: Request): Promise<Response> {
  const body = await request.text();
  const env = getEnv();
  if (env.slackSigningSecret) {
    if (!verifySlackSignature(env.slackSigningSecret, request.headers, body)) {
      return Response.json({ error: 'bad signature' }, { status: 401 });
    }
  } else if (env.appEnv !== 'sandbox') {
    // A deployed environment (ci, preview, production) without a signing
    // secret would accept an unauthenticated write into every workspace.
    // The connection package sets it; until then the route refuses
    // everything — the email intake route's posture. Only the local
    // sandbox (dev) keeps the unsigned path.
    return Response.json({ error: 'Slack signing secret is not configured' }, { status: 503 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return Response.json({ action: 'ignored', reason: 'unrecognized_payload' });
  }

  const outcome = await intakeSlackEvent(getDb(), payload);
  // Auto-join (K-5): a received message about a problem that already has
  // a flock in the air adds that conversation to it, once per person.
  // Hunch clustering (K-3): the message joins the sample Ami counts, and
  // a third different customer with the same problem raises the hunch.
  // A failed or skipped step never fails the intake itself.
  if (outcome.action === 'received') {
    const event = (payload as { event?: { text?: string } }).event;
    if (event?.text) {
      try {
        await autoJoinFlock(getDb(), {
          organizationId: outcome.organizationId,
          conversationId: outcome.conversationId,
          messageText: event.text,
        });
      } catch (error) {
        console.error('flock auto-join failed.', error);
      }
      try {
        await clusterHunches(getDb(), { organizationId: outcome.organizationId });
      } catch (error) {
        console.error('hunch clustering failed.', error);
      }
    }
  }
  return Response.json(outcome, { headers: { 'cache-control': 'no-store' } });
}
