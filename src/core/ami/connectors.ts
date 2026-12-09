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
import type { GmailConnector } from '@/integrations/gmail/types';
import type { SlackConnector } from '@/integrations/slack/types';
import type { StripeConnector } from '@/integrations/stripe/types';

import type { AmiSendConnectors } from './send';

export interface AmiLiveConnectors extends AmiSendConnectors {
  stripe: StripeConnector;
  gmail?: GmailConnector;
  slack?: SlackConnector;
}

/** The connectors a signed-in edge or cron uses against the live providers. */
export function amiLiveConnectors(): AmiLiveConnectors {
  const mode = resolveAdapterMode(getEnv());
  return {
    stripe: createStripeConnector(mode),
    gmail: createGmailConnector(mode),
    slack: createSlackConnector(mode),
  };
}

/** The Ami model the edges answer with (decision 0005: mode dispatch). */
export function amiModel(): ReturnType<typeof createAmiModel> {
  const mode = resolveAdapterMode(getEnv());
  return createAmiModel(mode);
}
