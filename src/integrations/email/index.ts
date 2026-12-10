/**
 * The email adapter (decisions 0004, 0024): every email Pigeon sends goes
 * through here, never straight to a provider. Emulated mode records each
 * send in an outbox a test can inspect; production sends through SMTP
 * (Google Workspace, decision 0024). Development mode has no real
 * transport: SMTP credentials are production-only, so a preview deployment
 * refuses outbound email with AdapterNotImplementedError, which delivery
 * call sites already treat as "no connector".
 *
 * The adapter owns transport; the templates in src/emails own the words,
 * the layout and the sender identity (Q-10) — this folder never overrides
 * a From address or subject.
 */
import { getEnv } from '@/env';
import { AdapterNotImplementedError } from '../errors';
import { resolveAdapterMode, type AdapterMode } from '../modes';
import { createEmailDouble } from '@/emulated/email-double';
import { createSmtpEmailConnector } from './smtp';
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
 * src/emulated; production sends through SMTP (decision 0024), whose
 * Workspace credentials the validated environment carries.
 */
export function createEmailConnector(mode: AdapterMode, emulated?: EmailConnector): EmailConnector {
  if (mode === 'emulated') return emulated ?? createEmailDouble();
  if (mode === 'production') {
    const env = getEnv();
    return createSmtpEmailConnector(
      { host: env.smtpHost, port: env.smtpPort, user: env.smtpUser, pass: env.smtpPass },
      mode,
    );
  }
  throw new AdapterNotImplementedError('SMTP', mode);
}
