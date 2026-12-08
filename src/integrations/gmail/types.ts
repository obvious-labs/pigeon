/**
 * The Gmail connector (decision 0008): read and send the connected support
 * address only (W-7, W-52).
 */

export interface IncomingEmail {
  threadId: string;
  from: string;
  to: string;
  subject: string;
  body: string;
  receivedAt: string;
}

export type SendReplyResult = { ok: true; sentAt: string } | { ok: false; reason: string };

export interface GmailConnector {
  fetchMessages(): Promise<IncomingEmail[]>;
  sendReply(threadId: string, text: string): Promise<SendReplyResult>;
}
