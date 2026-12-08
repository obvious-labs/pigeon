/**
 * The real email transport (decision 0004): Resend, for the development
 * (preview) and production modes. Emulated mode never reaches this file —
 * src/integrations/email/index.ts hands back the scripted double there.
 */
import { Resend } from 'resend';

import { EnvError } from '@/env';

import { assertCredentialsForMode } from '../credentials';
import { CredentialModeError } from '../errors';
import type { AdapterMode } from '../modes';
import type { EmailConnector, SendEmailRequest, SendEmailResult } from './types';

/**
 * Builds the Resend connector for a real mode. The key comes from the
 * validated environment; the mode guard runs again at this boundary because
 * credentials also arrive at runtime (swap-a-key paths).
 */
export function createResendEmailConnector(
  apiKey: string | undefined,
  mode: AdapterMode,
): EmailConnector {
  if (apiKey === undefined || apiKey === '') {
    throw new EnvError(`RESEND_API_KEY is required when the email adapter mode is ${mode}`);
  }
  assertCredentialsForMode('Resend', { apiKey }, mode);

  const resend = new Resend(apiKey);

  return {
    async send(request: SendEmailRequest): Promise<SendEmailResult> {
      const { data, error } = await resend.emails.send({
        from: request.from,
        to: request.to,
        subject: request.subject,
        html: request.html,
        text: request.text,
        ...(request.inReplyTo ? { headers: { 'In-Reply-To': request.inReplyTo } } : {}),
      });

      if (error !== null) {
        // Surface the provider's own words: a swallowed send failure would
        // look like a sign-in that worked while nobody received anything.
        throw new CredentialModeError(`Resend declined the send: ${error.name} — ${error.message}`);
      }

      return { ok: true, id: data.id, sentAt: new Date().toISOString() };
    },
  };
}
