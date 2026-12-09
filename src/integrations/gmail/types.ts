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

/**
 * Everything a reply needs (W-39): the thread to answer in, the recipient
 * and subject that ride the reply, and the body. The provider gets the
 * complete request — no caller-side assembly inside the adapter.
 */
export interface GmailReplyRequest {
  threadId: string;
  to: string;
  subject: string;
  text: string;
}

export interface GmailConnector {
  fetchMessages(): Promise<IncomingEmail[]>;
  sendReply(request: GmailReplyRequest): Promise<SendReplyResult>;
}
