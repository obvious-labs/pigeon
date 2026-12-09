/**
 * The emulated inbound-email intake (decision 0008): the same intake flow
 * the real adapter serves, minus the provider. A checker's sender script
 * POSTs a signed envelope straight to the webhook route, signing with the
 * same Standard Webhooks convention the provider uses, so "a customer
 * emailed support" is reproducible in CI, sandboxes and local dev with no
 * provider credentials and no outbound mail.
 */
import { CredentialModeError } from '../errors';
import { parseEmailIntakeEvent, verifyEmailIntakeSignature } from './intake-verify';
import type { EmailIntakeConnector } from './intake-types';

export function createEmulatedEmailIntakeConnector(
  webhookSecret: string | undefined,
): EmailIntakeConnector {
  if (webhookSecret === undefined || webhookSecret === '') {
    throw new CredentialModeError(
      'EMAIL_INTAKE_WEBHOOK_SECRET is required even in emulated mode: ' +
        'the sender script signs with the same secret the route verifies.',
    );
  }
  const secret = webhookSecret;
  return {
    verifyEvent(headers: Headers, rawBody: string): boolean {
      return verifyEmailIntakeSignature(secret, headers, rawBody);
    },
    parseEvent(rawBody: string): ReturnType<EmailIntakeConnector['parseEvent']> {
      // Emulated senders carry the body inline; the provider's payload
      // does not, so the real adapter leaves it to the body fetch.
      return parseEmailIntakeEvent(rawBody, {
        body: inlineBodyOf(rawBody),
      });
    },
  };
}

/** The inline body field the emulated sender includes, empty when absent. */
function inlineBodyOf(rawBody: string): string {
  try {
    const parsed = JSON.parse(rawBody) as { data?: { body?: unknown } };
    const body = parsed.data?.body;
    return typeof body === 'string' ? body : '';
  } catch {
    return '';
  }
}
