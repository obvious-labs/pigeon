/**
 * The inbound-email adapter (decision 0008): a customer emails the
 * workspace's support address, the provider delivers an `email.received`
 * event, and intake turns it into a conversation. Intent only — no SDK
 * types and no vendor names beyond the adapter's own folder.
 *
 * The provider's webhook payload is metadata only (per the provider's
 * docs: from, to, subject, ids — no body), so the real adapter fetches
 * the body with the same credentials the webhook event names.
 */

/**
 * One inbound email as intake receives it. `body` starts empty for
 * metadata-only webhook payloads; the real adapter fills it (or the
 * emulated sender includes it directly).
 */
export interface InboundEmailEvent {
  /** The envelope sender, exactly as the provider parsed it ("Nell <nell@x>"). */
  from: string;
  /** The address the mail was delivered to — the routing key. */
  to: string;
  subject: string;
  /** The text body when the provider carries it; empty when metadata-only. */
  body: string;
  /** The provider's message id, used for idempotent redelivery. */
  messageId: string;
  /** The provider's received-email id, the key to fetch the body for metadata-only payloads. */
  emailId?: string;
  /** The provider's thread id, when the mail continues an existing thread (C-3). */
  threadId?: string;
  receivedAt: string;
}

/**
 * The webhook the route calls: verify an event's signature, then apply
 * it. Verification is the adapter's job, not the route's, so a caller
 * cannot skip it by reaching for a different edge.
 */
export interface EmailIntakeConnector {
  /** True when the event's signature verifies against the secret. */
  verifyEvent(headers: Headers, rawBody: string): boolean;
  /** The event the raw body carries, once verified. */
  parseEvent(rawBody: string): InboundEmailEvent | null;
  /**
   * The body for a metadata-only event (the real provider's payloads),
   * fetched from the provider with the event's own ids. Emulated mode
   * omits it — its sender carries the body inline.
   */
  fetchBody?(event: InboundEmailEvent): Promise<string>;
}
