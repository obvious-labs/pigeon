/**
 * The Slack connector (decision 0008): read shared customer channels, post
 * replies in-thread (W-53).
 */

export interface SharedChannel {
  channelId: string;
  name: string;
}

export interface ChannelMessage {
  channelId: string;
  threadId: string;
  /**
   * Slack's envelope event_id (OD10-04): the delivery's unique identity,
   * the intake idempotency key — Slack delivers at least once, and the
   * message_intake_identity_idx unique index refuses a second row for one
   * event id, so a replay or a racing re-delivery lands as one message.
   * The emulated seam may omit it; those events dedupe on thread + text.
   */
  eventId?: string;
  /**
   * The best display name the event offers: a real name from the sender's
   * profile when one was carried, else their raw provider user id.
   */
  author: string;
  /** The sender's raw provider user id, when the author came from a profile. */
  authorId?: string;
  /** The sender's email from the provider profile, when carried. */
  authorEmail?: string;
  text: string;
  sentAt: string;
}

export type SlackConnectResult =
  { ok: true; sharedChannels: number } | { ok: false; reason: string };

export type SlackPostReplyResult = { ok: true; postedAt: string } | { ok: false; reason: string };

/** The full request a threaded reply needs: Slack's chat.postMessage takes
 * the channel id and the parent message's ts together — a ts alone cannot
 * be resolved back to a channel. */
export interface SlackReplyRequest {
  channelId: string | null;
  threadId: string;
  text: string;
}

export interface SlackConnector {
  connect(): Promise<SlackConnectResult>;
  fetchSharedChannelMessages(channelId: string): Promise<ChannelMessage[]>;
  postReply(request: SlackReplyRequest): Promise<SlackPostReplyResult>;
}
