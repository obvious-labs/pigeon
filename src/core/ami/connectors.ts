/**
 * The live connectors the Ami answer and send edges use, built here (core)
 * because the boundary rule lets core call integrations and keeps the app
 * actions free of provider imports. Tests pass their own doubles instead.
 */
import { getEnv } from '@/env';
import { getConnector, listPigeonholes } from '@/data-access/setup';
import type { AnyDb } from '@/data-access/types';
import { createAmiModel } from '@/integrations/ami';
import { createConnectorLookup, type ConnectorLookup } from '@/integrations/ami/lookup';
import { createGmailConnector } from '@/integrations/gmail';
import { createSlackConnector } from '@/integrations/slack';
import { createStripeConnector } from '@/integrations/stripe';
import { createStripeRealConnector } from '@/integrations/stripe/real';
import { resolveAdapterMode } from '@/integrations/modes';
import { AdapterNotImplementedError, CredentialModeError } from '@/integrations/errors';
import type { GmailConnector } from '@/integrations/gmail/types';
import type { SlackConnector } from '@/integrations/slack/types';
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
  db: Parameters<typeof getConnector>[0],
  organizationId: string,
): Promise<AmiLiveConnectors> {
  const [gmailConnection, slackConnection, stripeConnection] = await Promise.all([
    getConnector(db, { organizationId, kind: 'gmail' }),
    getConnector(db, { organizationId, kind: 'slack' }),
    getConnector(db, { organizationId, kind: 'stripe' }),
  ]);
  // 2026-12-09: the stored Gmail access token is about an hour of consent;
  // an expired one is refreshed through the row's refresh token here, so a
  // day-old connection still sends.
  const gmailAccessToken = await ensureFreshGmailToken(db, gmailConnection);
  const mode = resolveAdapterMode(getEnv());
  const connectors = amiLiveConnectors({
    gmailAccessToken,
    slackBotToken: slackConnection?.accessToken ?? undefined,
  });
  // D-2: the dispatch's refund reads and writes with the workspace's own
  // stored restricted key — without it the real adapter answers every
  // refund key_refused and a person-approved refund could never run. The
  // same seam Gmail's consent token and Slack's bot token ride. Emulated
  // mode keeps the scripted double: the demo path is untouched (SR-8).
  const stripeKey =
    mode !== 'emulated' && stripeConnection?.state === 'connected'
      ? (stripeConnection.accessToken ?? undefined)
      : undefined;
  if (stripeKey) {
    return {
      ...connectors,
      stripe: createStripeRealConnector({ accountKey: stripeKey }),
    };
  }
  return connectors;
}

/**
 * The workspace's real connector lookup (W-22, todo_JIh9oJ6x): the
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
  const [stripeRow, githubRow, notionRow] = await Promise.all([
    getConnector(db, { organizationId, kind: 'stripe' }),
    getConnector(db, { organizationId, kind: 'github' }),
    getConnector(db, { organizationId, kind: 'notion' }),
  ]);
  return createConnectorLookup({
    // The paste flow persists the restricted key on the row (decision
    // 0025's follow-up), so a connected Stripe workspace's key reaches
    // the adapter here; a connected row without one (reconnect writes it
    // every time, so this is only historical rows) stays a silent skip.
    stripeKey: stripeRow?.state === 'connected' ? (stripeRow.accessToken ?? undefined) : undefined,
    github:
      githubRow?.state === 'connected' &&
      githubRow.accessToken &&
      env.githubAppId &&
      env.githubPrivateKey
        ? {
            installationId: githubRow.accessToken,
            appId: env.githubAppId,
            privateKey: env.githubPrivateKey,
          }
        : undefined,
    // The owner's Dec 10 reversal of decision 0025's skip: the OAuth
    // token the Notion callback stored drives the lookup's page search.
    notionToken:
      notionRow?.state === 'connected' ? (notionRow.accessToken ?? undefined) : undefined,
  });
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
  db: Parameters<typeof getConnector>[0],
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
    lookup: await workspaceConnectorLookup(db, organizationId),
  });
}
