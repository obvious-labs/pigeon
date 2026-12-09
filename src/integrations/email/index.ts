/**
 * The email adapter (decision 0004): every email Pigeon sends goes through
 * here, never straight to Resend. Emulated mode records each send in an
 * outbox a test can inspect; development and production modes send through
 * Resend with the mode's key.
 *
 * The adapter owns transport and sender identity (Q-10); the templates in
 * src/emails own the words and the layout.
 */
import { getEnv } from '@/env';
import { AdapterNotImplementedError } from '../errors';
import { resolveAdapterMode, type AdapterMode } from '../modes';
import { createEmailDouble } from '@/emulated/email-double';
import { createResendEmailConnector } from './resend';
import { createEmailIntakeConnector } from './intake';
import { createEmulatedEmailIntakeConnector } from './intake-emulated';
import type { EmailIntakeConnector } from './intake-types';
import type { Env } from '@/env';
import type { EmailConnector } from './types';

export type { EmailConnector } from './types';

/**
 * The inbound-email intake adapter, dispatched per mode (decision 0008):
 * emulated verifies the sender script's signature and parses its inline
 * body; the real adapter serves the provider's signed webhook. Dispatch
 * lives here with the adapters: core never constructs an emulated adapter
 * directly.
 */
export function createEmailIntakeConnectorFor(
  env: Pick<Env, 'appEnv' | 'emailIntakeWebhookSecret' | 'resendApiKey'>,
): EmailIntakeConnector {
  const mode = resolveAdapterMode(env);
  return mode === 'emulated'
    ? createEmulatedEmailIntakeConnector(env.emailIntakeWebhookSecret)
    : createEmailIntakeConnector(env.emailIntakeWebhookSecret, mode, {
        resendApiKey: env.resendApiKey,
      });
}

/**
 * Mode dispatch (decision 0008): emulated is the default everywhere but a
 * production deploy. The emulated connector is the scripted double from
 * src/emulated; development and production send through Resend
 * (decision 0004), whose key the validated environment carries.
 */
export function createEmailConnector(mode: AdapterMode, emulated?: EmailConnector): EmailConnector {
  if (mode === 'emulated') return emulated ?? createEmailDouble();
  if (mode === 'development' || mode === 'production') {
    return createResendEmailConnector(getEnv().resendApiKey, mode);
  }
  throw new AdapterNotImplementedError('Resend', mode);
}
