/**
 * The email adapter's intent: send an email. No SDK types and no vendor
 * names beyond the adapter's own folder (decision 0004).
 */

export interface SendEmailRequest {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  inReplyTo?: string;
}

export interface SendEmailResult {
  ok: boolean;
  id?: string;
  sentAt: string;
}

export interface EmailConnector {
  send(request: SendEmailRequest): Promise<SendEmailResult>;
}
