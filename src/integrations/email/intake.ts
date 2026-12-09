/**
 * The real inbound-email adapter (decision 0004): the provider's
 * `email.received` webhook, signed per the Standard Webhooks convention.
 * The secret is minted when the webhook endpoint is registered and lives
 * in the validated environment. Emulated mode never reaches this file.
 *
 * The provider's webhook payload is metadata only — no body — so after
 * verification the adapter fetches the text through the provider's
 * receiving API with the event's own `email_id`, deadline-bounded like
 * every external await (the /onboarding 504 rule).
 *
 * The adapter refuses to construct without a secret: an unauthenticated
 * write into every workspace's inbox is the one failure this adapter
 * must never have (the same posture as the Slack events route in
 * production, moved into the adapter).
 */
import { Resend } from 'resend';

import { raceDeadline } from '../deadline';
import { CredentialModeError } from '../errors';
import type { AdapterMode } from '../modes';
import { parseEmailIntakeEvent, verifyEmailIntakeSignature } from './intake-verify';
import type { EmailIntakeConnector, InboundEmailEvent } from './intake-types';

/** A body fetch that outlives its budget delays a webhook response; it never suspends one. */
const BODY_FETCH_BUDGET_MS = 10_000;

export function createEmailIntakeConnector(
  webhookSecret: string | undefined,
  mode: AdapterMode,
  deps?: { resendApiKey?: string },
): EmailIntakeConnector {
  if (webhookSecret === undefined || webhookSecret === '') {
    throw new CredentialModeError(
      `EMAIL_INTAKE_WEBHOOK_SECRET is required when the email adapter mode is ${mode}. ` +
        'Register the intake webhook endpoint to mint one.',
    );
  }
  const secret = webhookSecret;
  // The receiving client is constructed lazily: a deployment can hold a
  // webhook secret without holding a send key, and the connector must
  // still verify signatures before anything needs the API.
  let client: Resend | undefined;
  const resendClient = (): Resend => {
    if (deps?.resendApiKey === undefined || deps.resendApiKey === '') {
      throw new CredentialModeError(
        `RESEND_API_KEY is required to fetch an email body when the email adapter mode is ${mode}.`,
      );
    }
    client ??= new Resend(deps.resendApiKey);
    return client;
  };

  return {
    verifyEvent(headers: Headers, rawBody: string): boolean {
      return verifyEmailIntakeSignature(secret, headers, rawBody);
    },

    parseEvent(rawBody: string): InboundEmailEvent | null {
      return parseEmailIntakeEvent(rawBody, { body: '' });
    },

    async fetchBody(event: InboundEmailEvent): Promise<string> {
      if (event.emailId === undefined) {
        // No provider id to fetch with: file the mail on metadata alone
        // rather than refuse it — the subject still routes the customer.
        return '';
      }
      const { data, error } = await raceDeadline(
        resendClient().emails.receiving.get(event.emailId),
        BODY_FETCH_BUDGET_MS,
        () =>
          new CredentialModeError(
            `Receiving fetch for ${event.emailId} exceeded ${BODY_FETCH_BUDGET_MS}ms; the intake cannot wait for the body.`,
          ),
      );
      if (error !== null) {
        // Surface the provider's own words (same posture as the send path):
        // a silent body failure would file a subject-only conversation and
        // look like the customer sent an empty mail.
        throw new CredentialModeError(
          `Resend declined the receiving fetch: ${error.name} — ${error.message}`,
        );
      }
      return data.text ?? '';
    },
  };
}
