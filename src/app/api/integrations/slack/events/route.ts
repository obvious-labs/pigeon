/**
 * The Slack events route (C-11): Slack (or the checker, or a test)
 * delivers shared-channel messages here; intake turns each one into a
 * conversation for the workspace the channel belongs to. Thin edge: read
 * the body, verify the request through core (the local sandbox may run
 * without a signing secret; every deployed environment refuses one), call
 * one core function, shape the response.
 */
import { after } from 'next/server';
import { getDb } from '@/db';
import { getEnv } from '@/env';
import { intakeSlackEvent } from '@/core/conversations/slack-intake';
import { verifySlackRequest } from '@/core/intake/slack';
import { autoJoinFlock, clusterHunches } from '@/core/flocks/service';
import { runIntakeKicks } from '@/core/jobs/kicks';

export async function POST(request: Request): Promise<Response> {
  const body = await request.text();
  const verification = verifySlackRequest(getEnv(), request.headers, body);
  if (!verification.ok) {
    return Response.json({ error: verification.error }, { status: verification.status });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return Response.json({ action: 'ignored', reason: 'unrecognized_payload' });
  }

  const outcome = await intakeSlackEvent(getDb(), payload);
  // Slack's URL verification (Events API): the response body must be
  // exactly the challenge string, plain text — not JSON-wrapped. Shaped
  // at the edge because Slack's contract is about raw HTTP bytes.
  if (outcome.action === 'challenge') {
    return new Response(outcome.challenge, {
      status: 200,
      headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' },
    });
  }
  // Auto-join (K-5): a received message about a problem that already has
  // a flock in the air adds that conversation to it, once per person.
  // Hunch clustering (K-3): the message joins the sample Ami counts, and
  // a third different customer with the same problem raises the hunch.
  // A failed or skipped step never fails the intake itself.
  if (outcome.action === 'received') {
    // The intake kick (DB-3): this request is the pipeline's beat on
    // Vercel Hobby — the send sweeps and the flock landing check ride
    // it through after(), never blocking the response. A failed kick
    // logs its own error; the daily catch-up cron covers the rest.
    after(() => runIntakeKicks(getDb()));
    const event = (payload as { event?: { text?: string } }).event;
    if (event?.text) {
      try {
        await autoJoinFlock(getDb(), {
          organizationId: outcome.organizationId,
          conversationId: outcome.conversationId,
          messageText: event.text,
          channel: 'slack',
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
