/**
 * Email intake (C-1): a customer emails the workspace's support address,
 * the provider (or the emulated sender, in emulated mode) delivers an
 * `email.received` event, and the mail becomes a conversation for that
 * workspace. Routing is the support address itself (decision 0008): the
 * address resolves the workspace, the Gmail connector row proves the
 * connection, and nothing lands on a demo or default fallback. Replies
 * that carry the same provider thread id join the conversation they
 * belong to (C-3).
 */
import { getConnectorByKind } from '@/data-access/inbox';
import type { AnyDb } from '@/data-access/types';
import { autoJoinFlock, clusterHunches } from '@/core/flocks/service';
import { recordConversationStarted } from '@/core/billing/service';
import {
  createEmailCustomer,
  createEmailIntakeConversation,
  createEmailIntakeMessage,
  findConversationIdByEmailThread,
  findCustomerByEmail,
  findIncomingEmailMessage,
  getOrganizationBySupportAddress,
  touchConversation,
} from '@/data-access/email-intake';
import { createEmailIntakeConnector } from '@/integrations/email/intake';
import { createEmulatedEmailIntakeConnector } from '@/integrations/email/intake-emulated';
import { resolveAdapterMode, type AdapterMode } from '@/integrations/modes';
import type { InboundEmailEvent } from '@/integrations/email/intake-types';
import type { AmiModel } from '@/integrations/ami/types';
import { answerOnArrival } from '@/core/ami/arrival';

/**
 * The slice of the environment the intake webhook reads: the adapter mode
 * selector and the intake signing secret. Structural so core stays free of
 * the env edge; the route passes its parsed env directly.
 */
export type EmailIntakeEnv = {
  appEnv: 'sandbox' | 'ci' | 'preview' | 'production';
  emailIntakeWebhookSecret?: string;
  resendApiKey?: string;
};

/** The subject a new conversation carries, minus the reply prefix. */
export function subjectFromEmail(subject: string): string {
  const stripped = subject.replace(/^(re|fwd?)\s*:\s*/i, '').trim();
  if (stripped.length === 0) {
    return '(no subject)';
  }
  return stripped;
}

/** The display name from an envelope sender: "Nell <nell@x>" → "Nell". */
export function senderName(from: string): { email: string; name: string } {
  const angle = from.lastIndexOf('<');
  if (angle !== -1 && from.endsWith('>')) {
    const name = from.slice(0, angle).trim().replace(/^"|"$/g, '');
    const email = from.slice(angle + 1, -1).trim();
    return { email, name: name === '' ? email : name };
  }
  return { email: from.trim(), name: from.trim() };
}

export type EmailIntakeResult =
  | { ok: true; organizationId: string; conversationId: string; created: boolean }
  | {
      ok: false;
      reason: 'unknown_recipient' | 'connector_not_connected';
    };

/**
 * One inbound email becomes (or joins) a conversation. Idempotent: the
 * provider delivers at least once, and a second delivery of the same
 * message id finds the message already stored and changes nothing.
 */
export async function intakeEmail(
  db: AnyDb,
  event: InboundEmailEvent,
  ami?: AmiModel,
): Promise<EmailIntakeResult> {
  // The recipient address is the routing key (C-1). Lower-cased once,
  // here, so the lookup and every comparison agree on one spelling.
  const recipient = senderName(event.to).email.toLowerCase();
  const workspace = await getOrganizationBySupportAddress(db, recipient);
  if (!workspace) {
    // No demo/default fallback: an unmapped address lands nowhere.
    return { ok: false, reason: 'unknown_recipient' };
  }
  const organizationId = workspace.id;

  // The connector must be connected (W-7, W-51): mail for a workspace
  // that has not connected its Gmail refuses to land until it is.
  const gmail = await getConnectorByKind(db, organizationId, 'gmail');
  if (!gmail || gmail.state !== 'connected') {
    return { ok: false, reason: 'connector_not_connected' };
  }

  // Thread continuation (C-3): the provider thread id ties a reply to
  // the conversation it answers; without one, the mail opens a thread.
  const threadKey = event.threadId ?? event.messageId;
  const existingConversationId =
    event.threadId !== undefined
      ? await findConversationIdByEmailThread(db, organizationId, event.threadId)
      : undefined;

  const already = await findIncomingEmailMessage(db, organizationId, threadKey, event.body);
  if (already) {
    return { ok: true, organizationId, conversationId: already.conversationId, created: false };
  }

  const sender = senderName(event.from);
  const senderEmail = sender.email.toLowerCase();
  const receivedAt = new Date(event.receivedAt);
  const sentAt = Number.isNaN(receivedAt.getTime()) ? new Date() : receivedAt;

  let conversationId = existingConversationId;
  const created = !existingConversationId;
  if (!conversationId) {
    let customerId = (await findCustomerByEmail(db, organizationId, senderEmail))?.id;
    customerId ??= (
      await createEmailCustomer(db, {
        organizationId,
        email: senderEmail,
        name: sender.name,
      })
    ).id;
    conversationId = (
      await createEmailIntakeConversation(db, {
        organizationId,
        customerId,
        subject: subjectFromEmail(event.subject),
        receivedAt: sentAt,
      })
    ).id;
  }

  await createEmailIntakeMessage(db, {
    organizationId,
    conversationId,
    body: event.body,
    externalThreadId: threadKey,
    sentAt,
  });
  if (!created) {
    await touchConversation(db, organizationId, conversationId, sentAt);
  }
  if (created) {
    // W-67: the meter counts every new conversation while Fledgling. A
    // counting failure is visible, never an intake failure.
    try {
      await recordConversationStarted(db, organizationId);
    } catch (error) {
      console.error('conversation counting failed.', error);
    }
  }
  // Flock seams (K-3, K-5): the stored message can auto-join an open flock
  // and joins Ami's hunch sample. A failure here never fails the intake.
  try {
    await autoJoinFlock(db, {
      organizationId,
      conversationId,
      messageText: event.body,
    });
  } catch (error) {
    console.error('flock auto-join failed.', error);
  }
  try {
    await clusterHunches(db, { organizationId });
  } catch (error) {
    console.error('hunch clustering failed.', error);
  }
  // Ami works on the arrival (W-44, W-45, W-46): sort by the holes'
  // current descriptions, honor the current autonomy, follow the current
  // house rules — all read now, not at enqueue time. A model fault never
  // fails the intake; the message stays filed for the catch-up cron.
  await answerOnArrival(db, { organizationId, conversationId }, ami);
  return { ok: true, organizationId, conversationId, created };
}

/** What a verified (or refused) webhook delivery produced. The route maps each kind to a status. */
export type EmailWebhookOutcome =
  | { kind: 'secret_unconfigured' }
  | { kind: 'unauthorized' }
  | { kind: 'unrecognized' }
  | { kind: 'ignored'; reason: 'unknown_recipient' | 'connector_not_connected' }
  | {
      kind: 'received';
      organizationId: string;
      conversationId: string;
      created: boolean;
    };

/**
 * The edge's one core call (decision 0008): pick the adapter mode from the
 * environment, verify the delivery's signature through it, parse the event,
 * and file it. Routes stay thin — they read the body, call this, shape the
 * HTTP response — and never import the integrations layer themselves.
 *
 * When the adapter's body fetch fails (metadata-only payloads need one),
 * the error propagates: the provider retries a 500, which is the correct
 * answer to "the mail arrived but we could not read it".
 */
export async function intakeEmailWebhook(
  db: AnyDb,
  env: EmailIntakeEnv,
  headers: Headers,
  rawBody: string,
): Promise<EmailWebhookOutcome> {
  const secret = env.emailIntakeWebhookSecret;
  if (!secret) {
    return { kind: 'secret_unconfigured' };
  }
  const mode: AdapterMode = resolveAdapterMode(env);
  const connector =
    mode === 'emulated'
      ? createEmulatedEmailIntakeConnector(secret)
      : createEmailIntakeConnector(secret, mode, {
          resendApiKey: env.resendApiKey,
        });

  if (!connector.verifyEvent(headers, rawBody)) {
    return { kind: 'unauthorized' };
  }
  const event = connector.parseEvent(rawBody);
  if (!event) {
    return { kind: 'unrecognized' };
  }
  if (event.body === '' && connector.fetchBody !== undefined) {
    event.body = await connector.fetchBody(event);
  }
  const result = await intakeEmail(db, event);
  if (!result.ok) {
    return { kind: 'ignored', reason: result.reason };
  }
  return {
    kind: 'received',
    organizationId: result.organizationId,
    conversationId: result.conversationId,
    created: result.created,
  };
}
