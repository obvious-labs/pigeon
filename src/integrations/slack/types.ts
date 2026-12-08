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
  author: string;
  text: string;
  sentAt: string;
}

export type SlackConnectResult =
  { ok: true; sharedChannels: number } | { ok: false; reason: string };

export type SlackPostReplyResult = { ok: true; postedAt: string } | { ok: false; reason: string };

export interface SlackConnector {
  connect(): Promise<SlackConnectResult>;
  fetchSharedChannelMessages(channelId: string): Promise<ChannelMessage[]>;
  postReply(threadId: string, text: string): Promise<SlackPostReplyResult>;
}
