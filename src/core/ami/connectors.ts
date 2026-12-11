/**
 * The live connectors the Ami answer and send edges use, built here (core)
 * because the boundary rule lets core call integrations and keeps the app
 * actions free of provider imports. Tests pass their own doubles instead.
 */
import { getEnv } from '@/env';
import { listPigeonholes } from '@/data-access/setup';
import { getOrganization } from '@/data-access/workspace';
import type { AnyDb } from '@/data-access/types';
import { createAmiModel } from '@/integrations/ami';
import { createConnectorLookup, type ConnectorLookup } from '@/integrations/ami/lookup';
import type { AmiReadingMode } from '@/integrations/ami/types';
import { createGmailConnector } from '@/integrations/gmail';
import { createSlackConnector } from '@/integrations/slack';
import { createStripeConnector } from '@/integrations/stripe';
import { createStripeRealConnector } from '@/integrations/stripe/real';
import { resolveAdapterMode } from '@/integrations/modes';
import { AdapterNotImplementedError, CredentialModeError } from '@/integrations/errors';
import type { GmailConnector } from '@/integrations/gmail/types';
import type { SlackConnector } from '@/integrations/slack/types';
import { readConnectorAccessToken } from '../connectors/credentials';
import { ensureFreshGmailToken } from '../connectors/gmail-token';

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

/** The connectors a signed-in edge uses against the live providers. */
export function amiLiveConnectors(options?: {
  gmailAccessToken?: string;
  slackBotToken?: string;
}): AmiLiveConnectors {
  const mode = resolveAdapterMode(getEnv());
  // W-39: in a real mode the Gmail connector rides the consent token the
  // callback stored. Without one there is no connection — the send path
  // reports that honestly instead of this factory throwing (a missing
  // connection is a send failure, not a crash).
  const gmail =
    mode === 'emulated'
      ? createGmailConnector(mode)
      : options?.gmailAccessToken
        ? optionalConnector('gmail', () =>
            createGmailConnector(mode, undefined, { accessToken: options.gmailAccessToken }),
          )
        : undefined;
  // C-11: the Slack connector rides the bot token the connect flow stored,
  // the same seam as Gmail's consent token.
  const slack =
    mode === 'emulated'
      ? createSlackConnector(mode)
      : options?.slackBotToken
        ? optionalConnector('slack', () =>
            createSlackConnector(mode, undefined, { botToken: options.slackBotToken }),
          )
        : undefined;
  return {
    stripe: optionalConnector('stripe', () => createStripeConnector(mode)),
    gmail,
    slack,
  };
}

/**
 * The live connectors for one organization's send, built from the tokens
 * its connector rows hold (Gmail's consent token W-39, Slack's bot token
 * C-11, Stripe's restricted key D-2). The catch-all cron dispatches drafts
 * across organizations, so it cannot pass one fixed set — each draft's
 * send builds its own.
 */
export async function amiLiveConnectorsForOrganization(
  db: AnyDb,
  organizationId: string,
): Promise<AmiLiveConnectors> {
  const mode = resolveAdapterMode(getEnv());
  const [gmailAccessToken, slackBotToken, stripeKey] = await Promise.all([
    ensureFreshGmailToken(db, organizationId),
    readConnectorAccessToken(db, { organizationId, kind: 'slack' }),
    mode !== 'emulated'
      ? readConnectorAccessToken(db, { organizationId, kind: 'stripe' })
      : Promise.resolve(undefined),
  ]);
  const connectors = amiLiveConnectors({
    gmailAccessToken,
    slackBotToken,
  });
  // D-2: the dispatch's refund reads and writes with the workspace's own
  // stored restricted key — without it the real adapter answers every
  // refund key_refused and a person-approved refund could never run. The
  // same seam Gmail's consent token and Slack's bot token ride. Emulated
  // mode keeps the scripted double: the demo path is untouched (SR-8).
  if (stripeKey) {
    return {
      ...connectors,
      stripe: createStripeRealConnector({ accountKey: stripeKey }),
    };
  }
  return connectors;
}

/**
 * The workspace's real connector lookup (W-22): the
 * credentials the connect flows stored, gathered into the lookup adapter
 * the answer pipeline asks per provider. Emulated mode needs none — the
 * double answers its own scripted facts — and a not-connected connector
 * contributes no credential, which the adapter reads as "no facts",
 * silently (2026-12-10: the gateway model's refusal used to log three
 * stack-traced warnings per answer on production). Notion rides the OAuth
 * token its callback stored (the owner's Dec 10 reversal of decision
 * 0025's skip); a workspace without one answers its requests no facts.
 */
async function workspaceConnectorLookup(
  db: AnyDb,
  organizationId: string,
): Promise<ConnectorLookup | undefined> {
  const env = getEnv();
  const mode = resolveAdapterMode(env);
  if (mode === 'emulated') return undefined;
  const [stripeKey, githubInstallationId, notionToken] = await Promise.all([
    readConnectorAccessToken(db, { organizationId, kind: 'stripe' }),
    readConnectorAccessToken(db, { organizationId, kind: 'github' }),
    readConnectorAccessToken(db, { organizationId, kind: 'notion' }),
  ]);
  return createConnectorLookup({
    stripeKey,
    github:
      githubInstallationId && env.githubAppId && env.githubPrivateKey
        ? {
            installationId: githubInstallationId,
            appId: env.githubAppId,
            privateKey: env.githubPrivateKey,
          }
        : undefined,
    notionToken,
  });
}

/**
 * The workspace's what-Ami-reads choice (issue #333), read fresh per model
 * build so a settings change binds the very next call, the way house rules
 * do (W-44). A row with no stored value, or one a client never wrote, reads
 * as the default: redact. Pure over the row; the callers fetch it.
 */
export function readingModeForWorkspace(
  row: { amiReading?: string | null } | undefined,
): AmiReadingMode {
  return row?.amiReading === 'full' ? 'full' : 'redact';
}

/**
 * The Ami model the edges answer with (decision 0005: mode dispatch).
 * The model sorts into a workspace's real pigeonholes, so the factory
 * loads them here — the bare `createAmiModel(mode)` call this replaces
 * left the emulated double on its built-in default sort ('how-to', a
 * name-key slug, not a hole id), which FK-violated on every re-sort
 * (T7, 2026-12-09). visitor.ts's widget path already worked this way.
 */
export async function amiModel(
  db: AnyDb,
  organizationId: string,
): Promise<ReturnType<typeof createAmiModel>> {
  const mode = resolveAdapterMode(getEnv());
  const env = getEnv();
  const pigeonholes = await listPigeonholes(db, organizationId);
  return createAmiModel(mode, undefined, {
    apiKey: env.aiGatewayApiKey,
    model: env.aiGatewayModel,
    pigeonholes: pigeonholes.map((hole) => ({
      id: hole.id,
      name: hole.name,
      description: hole.description,
    })),
    // The workspace's what-Ami-reads choice (issue #333), fresh per call.
    readingMode: readingModeForWorkspace(await getOrganization(db, organizationId)),
    lookup: await workspaceConnectorLookup(db, organizationId),
  });
}

/**
 * The Ami model for one workspace's answer work (T7's lesson, W-44/W-45):
 * the real model needs the gateway credentials AND the workspace's
 * pigeonholes — their names and current descriptions are what a sort
 * answers with — so a bare `amiModel()` call cannot sort or even start in
 * production. The visitor path already builds this way; the signed-in
 * edges use the same shape.
 */
export async function amiModelForWorkspace(
  db: AnyDb,
  organizationId: string,
): Promise<ReturnType<typeof createAmiModel>> {
  const env = getEnv();
  const holes = await listPigeonholes(db, organizationId);
  return createAmiModel(resolveAdapterMode(env), undefined, {
    apiKey: env.aiGatewayApiKey,
    model: env.aiGatewayModel,
    pigeonholes: holes.map((hole) => ({
      id: hole.id,
      name: hole.name,
      description: hole.description,
    })),
    // The workspace's what-Ami-reads choice (issue #333), fresh per call.
    readingMode: readingModeForWorkspace(await getOrganization(db, organizationId)),
    lookup: await workspaceConnectorLookup(db, organizationId),
  });
}
