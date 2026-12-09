/**
 * The inbound-email intake webhook (C-1): the provider — or the emulated
 * sender, in emulated mode — POSTs an `email.received` event here, the
 * adapter verifies its signature, and intake files the mail as a
 * conversation in the workspace that owns the recipient address.
 *
 * Same posture as the Slack events route: a request that does not verify
 * is refused (401), and an environment without the signing secret
 * refuses everything (503) — an unauthenticated write into a workspace's
 * inbox is the one failure this route must never have.
 */
import { getDb } from '@/db';
import { getEnv } from '@/env';
import { intakeEmailWebhook } from '@/core/conversations/email-intake';
import { NO_STORE } from '@/app/api/widget/shared';

export async function POST(request: Request): Promise<Response> {
  const rawBody = await request.text();
  const outcome = await intakeEmailWebhook(getDb(), getEnv(), request.headers, rawBody);
  switch (outcome.kind) {
    case 'secret_unconfigured':
      return Response.json(
        {
          error:
            'EMAIL_INTAKE_WEBHOOK_SECRET is not set in this environment; the intake endpoint cannot authenticate.',
        },
        { status: 503, headers: NO_STORE },
      );
    case 'unauthorized':
      return Response.json({ error: 'bad signature' }, { status: 401, headers: NO_STORE });
    case 'unrecognized':
      return Response.json(
        { action: 'ignored', reason: 'unrecognized_payload' },
        { headers: NO_STORE },
      );
    case 'ignored':
      return Response.json({ action: 'ignored', reason: outcome.reason }, { headers: NO_STORE });
    case 'received':
      return Response.json(
        {
          action: 'received',
          organizationId: outcome.organizationId,
          conversationId: outcome.conversationId,
          created: outcome.created,
        },
        { headers: NO_STORE },
      );
  }
}
