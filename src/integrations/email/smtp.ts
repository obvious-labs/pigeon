/**
 * The real email transport (decision 0024): SMTP, for production. Emulated
 * mode never reaches this file — src/integrations/email/index.ts hands back
 * the scripted double there, and development mode refuses before dispatch.
 *
 * The Workspace app password is a production credential, so the mode guard
 * runs again at this boundary (credentials also arrive at runtime) and the
 * transport is never constructed with credentials in the wrong mode.
 */
import nodemailer from 'nodemailer';

import { EnvError } from '@/env';

import { CredentialModeError } from '../errors';
import type { AdapterMode } from '../modes';
import type { EmailConnector, SendEmailRequest, SendEmailResult } from './types';

const DEFAULT_HOST = 'smtp.gmail.com';
const DEFAULT_PORT = 587;

/**
 * Builds the SMTP connector for production. Host and port carry defaults
 * (smtp.gmail.com:587 STARTTLS); the Workspace app password does not —
 * without it nothing can authenticate, so construction refuses loudly.
 */
export function createSmtpEmailConnector(
  credentials: {
    host?: string;
    port?: number;
    user?: string;
    pass?: string;
  },
  mode: AdapterMode,
): EmailConnector {
  if (mode !== 'production') {
    throw new CredentialModeError(
      `SMTP credentials are production credentials (decision 0024), and the email adapter mode is ${mode}.`,
    );
  }
  if (
    credentials.user === undefined ||
    credentials.user === '' ||
    credentials.pass === undefined ||
    credentials.pass === ''
  ) {
    throw new EnvError(
      'SMTP_USER and SMTP_PASS are required when the email adapter mode is production',
    );
  }

  const port = credentials.port ?? DEFAULT_PORT;
  const secure = port === 465;
  const transport = nodemailer.createTransport({
    host: credentials.host ?? DEFAULT_HOST,
    port,
    // 465 speaks TLS from the first byte; everything else upgrades with
    // STARTTLS, and the upgrade is required, never optional (decision 0024).
    secure,
    requireTLS: !secure,
    auth: { user: credentials.user, pass: credentials.pass },
  });

  return {
    async send(request: SendEmailRequest): Promise<SendEmailResult> {
      const info = await transport.sendMail({
        // Pass-through on purpose: the templates own the words, the layout
        // and the sender identity (Q-10), so the adapter never overrides a
        // From address or subject. A From the authenticated Workspace
        // account does not own is rewritten by Google — see the decision.
        from: request.from,
        to: request.to,
        subject: request.subject,
        html: request.html,
        text: request.text,
        ...(request.inReplyTo ? { headers: { 'In-Reply-To': request.inReplyTo } } : {}),
      });

      // A declined SMTP send rejects sendMail with the server's own response
      // text, which propagates unwrapped: a swallowed send failure would
      // look like a sign-in that worked while nobody received anything.
      return { ok: true, id: info.messageId, sentAt: new Date().toISOString() };
    },
  };
}
