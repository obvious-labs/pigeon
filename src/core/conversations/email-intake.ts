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
  findIncomingEmailMessageByIdentity,
  getOrganizationBySupportAddress,
  touchConversation,
} from '@/data-access/email-intake';
import { createEmailIntakeConnectorFor } from '@/integrations/email';
import type { InboundEmailEvent } from '@/integrations/email/intake-types';
import type { AmiModel } from '@/integrations/ami/types';
import { answerOnArrival } from '@/core/ami/arrival';
import { enforceIntakeHandoff } from './intake-handoff';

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
 * Postgres's unique-violation class, the error the intake-identity index
 * raises when a second delivery of one message id loses the insert race
 * against the first. The drivers surface it differently: postgres-js puts
 * the 23505 code on the error, PGlite wraps the server error in a cause
 * chain whose text is the spec's own message. Walk the chain for either
 * signal; a bounded depth keeps a self-cause cycle from spinning.
 */
const UNIQUE_CONSTRAINT_MESSAGE = 'duplicate key value violates unique constraint';

export function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && typeof current === 'object' && current !== null; depth += 1) {
    const candidate = current as { code?: unknown; message?: unknown; cause?: unknown };
    if (candidate.code === '23505') {
      return true;
    }
    if (
      typeof candidate.message === 'string' &&
      candidate.message.includes(UNIQUE_CONSTRAINT_MESSAGE)
    ) {
      return true;
    }
    current = candidate.cause;
  }
  return false;
}

/**
 * One inbound email becomes (or joins) a conversation. Idempotent on the
 * provider message id: the provider delivers at least once, and a second
 * delivery of the same message id finds the message already stored and
 * changes nothing — whatever the delivered body. The storage enforces it
 * too: the unique intake-identity index (migration 0017) refuses a second
 * row for one message id, so even two deliveries that race (Resend
 * retries a timed-out request while the first is still in flight) end as
 * one message, the loser answering a replay.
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

  const already = await findIncomingEmailMessage(
    db,
    organizationId,
    event.messageId,
    threadKey,
    event.body,
  );
  if (already) {
    return { ok: true, organizationId, conversationId: already.conversationId, created: false };
  }

  const sender = senderName(event.from);
  const senderEmail = sender.email.toLowerCase();
  const receivedAt = new Date(event.receivedAt);
  const sentAt = Number.isNaN(receivedAt.getTime()) ? new Date() : receivedAt;

  let conversationId: string;
  const created = !existingConversationId;
  // One delivery, one transaction: customer, conversation and message land
  // together or not at all, and the unique intake-identity index is the
  // arbiter — a delivery that loses the race to a concurrent one rolls back
  // here and answers the winner's row as a replay.
  try {
    conversationId = await db.transaction(async (tx) => {
      if (existingConversationId) {
        await createEmailIntakeMessage(tx, {
          organizationId,
          conversationId: existingConversationId,
          body: event.body,
          externalThreadId: threadKey,
          externalMessageId: event.messageId,
          sentAt,
        });
        return existingConversationId;
      }
      let customerId = (await findCustomerByEmail(tx, organizationId, senderEmail))?.id;
      customerId ??= (
        await createEmailCustomer(tx, {
          organizationId,
          email: senderEmail,
          name: sender.name,
        })
      ).id;
      const opened = (
        await createEmailIntakeConversation(tx, {
          organizationId,
          customerId,
          subject: subjectFromEmail(event.subject),
          receivedAt: sentAt,
        })
      ).id;
      await createEmailIntakeMessage(tx, {
        organizationId,
        conversationId: opened,
        body: event.body,
        externalThreadId: threadKey,
        externalMessageId: event.messageId,
        sentAt,
      });
      return opened;
    });
  } catch (error) {
    if (!isUniqueViolation(error)) {
      throw error;
    }
    // A concurrent delivery of the same message id won the insert race:
    // answer its row as a replay. No winner row means the conflict came
    // from somewhere this id does not own — surface it, never swallow it.
    const winner = await findIncomingEmailMessageByIdentity(db, organizationId, event.messageId);
    if (!winner) {
      throw error;
    }
    return { ok: true, organizationId, conversationId: winner.conversationId, created: false };
  }
  if (!created) {
    await touchConversation(db, organizationId, conversationId, sentAt);
  }
  // W-29/A-3: prices, contracts and legal matters go to a person — the
  // deterministic guard moves the conversation to Needs a human with a
  // handoff reason before Ami is ever asked, whatever the model would do.
  const handoff = await enforceIntakeHandoff(db, {
    organizationId,
    conversationId,
    subject: subjectFromEmail(event.subject),
    latestIncomingBody: event.body,
  });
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
  // They run on follow-ups too — the thread's later words can match a flock.
  try {
    await autoJoinFlock(db, {
      organizationId,
      conversationId,
      messageText: event.body,
      channel: 'gmail',
    });
  } catch (error) {
    console.error('flock auto-join failed.', error);
  }
  try {
    await clusterHunches(db, { organizationId });
  } catch (error) {
    console.error('hunch clustering failed.', error);
  }
  if (!created) {
    // A follow-up (A-5) must not re-run the pipeline over a conversation a
    // person may have moved, replied to or taken over: the thread's words
    // arrived, and Ami's earlier work on the conversation stands.
    return { ok: true, organizationId, conversationId, created };
  }
  // Ami works on the arrival (W-44, W-45, W-46): sort by the holes'
  // current descriptions, honor the current autonomy, follow the current
  // house rules — all read now, not at enqueue time. A model fault never
  // fails the intake; the message stays filed for the catch-up cron.
  // A handed-off conversation (A-3) skips the pipeline: answerConversation
  // refuses handoffReason rows, so the call would be a no-op anyway —
  // skipping it keeps the model cost off a conversation a person owns.
  if (!handoff.handedOff) {
    await answerOnArrival(db, { organizationId, conversationId }, ami);
  }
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
  const connector = createEmailIntakeConnectorFor(env);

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
