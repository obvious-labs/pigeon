/**
 * Webhook signature verification for the inbound-email intake, shared by
 * both adapter modes: the provider signs per the Standard Webhooks
 * convention (HMAC-SHA256 base64 over `{id}.{timestamp}.{rawBody}`, in a
 * `v1,<sig>` header), and the emulated sender signs the same way so the
 * two modes exercise identical verification. Pure and unit-provable.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

import { CredentialModeError } from '../errors';

import type { InboundEmailEvent } from './intake-types';

/**
 * The event the raw body carries, once verified. Both adapter modes
 * share this parser: the provider delivers `email.received` metadata
 * (from, to, subject, message_id, thread_id, created_at) with no body,
 * so callers state what body to use — the real adapter fetches it later
 * (receiving-connection package), the emulated sender carries it inline.
 */
export function parseEmailIntakeEvent(
  rawBody: string,
  body: { body: string },
): InboundEmailEvent | null {
  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return null;
  }
  if (typeof payload !== 'object' || payload === null) {
    return null;
  }
  const {
    type,
    data,
    created_at: createdAtTopLevel,
  } = payload as {
    type?: unknown;
    data?: unknown;
    created_at?: unknown;
  };
  if (type !== 'email.received' || typeof data !== 'object' || data === null) {
    return null;
  }
  const record = data as Record<string, unknown>;
  const to = record.to;
  const candidates = Array.isArray(to) ? to : [to];
  const recipient = candidates.find((entry): entry is string => typeof entry === 'string');
  if (
    typeof record.from !== 'string' ||
    recipient === undefined ||
    typeof record.subject !== 'string' ||
    typeof record.message_id !== 'string'
  ) {
    return null;
  }
  return {
    from: record.from,
    to: recipient,
    subject: record.subject,
    body: body.body,
    messageId: record.message_id,
    emailId: typeof record.email_id === 'string' ? record.email_id : undefined,
    threadId: typeof record.thread_id === 'string' ? record.thread_id : undefined,
    receivedAt:
      // The provider stamps the event top-level; tolerate a data-level
      // stamp for emulated senders that nest it.
      typeof createdAtTopLevel === 'string'
        ? createdAtTopLevel
        : typeof record.created_at === 'string'
          ? record.created_at
          : new Date().toISOString(),
  };
}

/** The provider's replay window, mirroring the Slack route's posture. */
const SIGNATURE_MAX_AGE_SECONDS = 5 * 60;

/** The signature header carries `v1,<base64>`; accept both spellings. */
const SIGNATURE_PREFIX = /^v1,?/;

/**
 * The secret's key form. `whsec_…` is `whsec_` plus base64, the Standard
 * Webhooks convention the provider mints; a plain value (dev, emulated
 * environments) is used as raw bytes. A malformed `whsec_` secret refuses
 * loudly instead of silently signing with the wrong key.
 */
export function secretKeyBytes(secret: string): Buffer {
  if (!secret.startsWith('whsec_')) {
    return Buffer.from(secret, 'utf8');
  }
  const bare = secret.slice('whsec_'.length);
  const decoded = Buffer.from(bare, 'base64');
  if (decoded.length === 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(bare) || bare.length % 4 !== 0) {
    throw new CredentialModeError(
      'EMAIL_INTAKE_WEBHOOK_SECRET starts with whsec_ but is not valid base64; ' +
        'a rotated or truncated secret cannot authenticate against the provider.',
    );
  }
  return decoded;
}

export function verifyEmailIntakeSignature(
  secret: string,
  headers: Headers,
  rawBody: string,
): boolean {
  const id = headers.get('svix-id');
  const timestamp = headers.get('svix-timestamp');
  const signature = headers.get('svix-signature');
  if (!id || !timestamp || !signature) {
    return false;
  }
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > SIGNATURE_MAX_AGE_SECONDS) {
    return false;
  }
  const key = secretKeyBytes(secret);
  const expected = createHmac('sha256', key)
    .update(`${id}.${timestamp}.${rawBody}`)
    .digest('base64');
  const provided = signature.replace(SIGNATURE_PREFIX, '');
  const expectedBytes = Buffer.from(expected, 'base64');
  const providedBytes = Buffer.from(provided, 'base64');
  if (expectedBytes.length !== providedBytes.length) {
    return false;
  }
  return timingSafeEqual(expectedBytes, providedBytes);
}
