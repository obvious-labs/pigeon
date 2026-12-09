/**
 * The live connectors the Ami answer and send edges use, built here (core)
 * because the boundary rule lets core call integrations and keeps the app
 * actions free of provider imports. Tests pass their own doubles instead.
 */
import { getEnv } from '@/env';
import { createAmiModel } from '@/integrations/ami';
import { createGmailConnector } from '@/integrations/gmail';
import { createSlackConnector } from '@/integrations/slack';
import { createStripeConnector } from '@/integrations/stripe';
import { resolveAdapterMode } from '@/integrations/modes';
import { AdapterNotImplementedError, CredentialModeError } from '@/integrations/errors';
import type { GmailConnector } from '@/integrations/gmail/types';
import type { SlackConnector } from '@/integrations/slack/types';

import type { AmiSendConnectors } from './send';

export interface AmiLiveConnectors extends AmiSendConnectors {
  gmail?: GmailConnector;
  slack?: SlackConnector;
}

/**
 * Build one connector, or undefined when the adapter has no real
 * implementation for this mode (decision 0008: the adapter owns mode and
 * refuses loudly). An unimplemented connector degrades the connector-derived
 * evidence gracefully — it never throws into an edge or render path. Any
 * other fault still propagates.
 */
function optionalConnector<T>(provider: string, build: () => T): T | undefined {
  try {
    return build();
  } catch (error) {
    if (error instanceof AdapterNotImplementedError || error instanceof CredentialModeError) {
      console.warn(`ami connectors: no ${provider} connection in this mode (${error.message})`);
      return undefined;
    }
    throw error;
  }
}

/** The connectors a signed-in edge or cron uses against the live providers. */
export function amiLiveConnectors(gmailAccessToken?: string): AmiLiveConnectors {
  const mode = resolveAdapterMode(getEnv());
  // W-39: in a real mode the Gmail connector rides the consent token the
  // callback stored. Without one there is no connection — the send path
  // reports that honestly instead of this factory throwing (a missing
  // connection is a send failure, not a crash).
  const gmail =
    mode === 'emulated'
      ? createGmailConnector(mode)
      : gmailAccessToken
        ? optionalConnector('gmail', () =>
            createGmailConnector(mode, undefined, { accessToken: gmailAccessToken }),
          )
        : undefined;
  return {
    stripe: optionalConnector('stripe', () => createStripeConnector(mode)),
    gmail,
    slack: optionalConnector('slack', () => createSlackConnector(mode)),
  };
}

/** The Ami model the edges answer with (decision 0005: mode dispatch). */
export function amiModel(): ReturnType<typeof createAmiModel> {
  const mode = resolveAdapterMode(getEnv());
  return createAmiModel(mode);
}
