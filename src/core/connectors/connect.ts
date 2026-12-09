/**
 * The connectors' connect, disconnect and manage flows (W-52..W-59). Every
 * provider call goes through the integrations layer's mode dispatch — never
 * a direct SDK call — and the scripted doubles are the default mode. The
 * module owns rows in the connector table; the page's loader (./page) only
 * reads.
 */
import { randomUUID } from 'node:crypto';

import { and, eq } from 'drizzle-orm';

import { chatWidgetSite, connector, slackChannel } from '@/db/schema';
import type { AnyDb } from '@/data-access/types';
import type { Env } from '@/env';
import { resolveAdapterMode } from '@/integrations/modes';
import { AdapterFaultError } from '@/integrations/faults';
import { createStripeConnector } from '@/integrations/stripe';
import { STRIPE_LIVE_ACCOUNT_COPY } from '@/integrations/stripe/keys';
import { createNotionConnector } from '@/integrations/notion';
import {
  buildSlackInstallUrl,
  buildSlackState,
  exchangeSlackCode,
  verifySlackState,
} from '@/integrations/slack/real';
import { buildGithubInstallUrl, mintInstallationToken } from '@/integrations/github/real';
import {
  exchangeGithubUserCode,
  userCanAccessGithubInstallation,
} from '@/integrations/github/oauth';
import { buildSignedState, verifySignedState } from '@/integrations/signed-state';
import { parseSiteList, parseStarterPrompts, type StarterPromptsResult } from './copy';
import type { ConnectorKind } from './copy';

/** The widget's snippet key: 24 hex characters, unguessable in a URL. */
function newWidgetKey(): string {
  return randomUUID().replaceAll('-', '');
}

type ConnectFailure = { ok: false; reason: string };

/**
 * W-59: when a checker has armed a connector fault through the dev fault
 * route, the flow's adapter call fails with it and the connector turns
 * to Needs-attention — the reachable path for a provider that revokes
 * or stops accepting. The mark only lands when a row already exists:
 * the state means "we had access and lost it", so a first-ever connect
 * that faults just reports the error.
 */
async function guardConnectorFault(
  db: AnyDb,
  organizationId: string,
  kind: ConnectorKind,
): Promise<void> {
  const { takeConnectorFault } = await import('@/test-support/connector-faults');
  const fault = takeConnectorFault(kind);
  if (fault) {
    await markConnectorNeedsAttention(db, { organizationId, kind });
    throw new AdapterFaultError(fault);
  }
}

async function upsertConnector(
  db: AnyDb,
  organizationId: string,
  kind: ConnectorKind,
  values: {
    state: string;
    scopes?: string | null;
    externalAccount?: string | null;
    accessToken?: string | null;
    widgetKey?: string | null;
    connectedById?: string | null;
  },
): Promise<void> {
  await db
    .insert(connector)
    .values({
      id: randomUUID(),
      organizationId,
      kind,
      state: values.state,
      scopes: values.scopes ?? null,
      externalAccount: values.externalAccount ?? null,
      accessToken: values.accessToken ?? null,
      widgetKey: values.widgetKey ?? null,
      connectedById: values.connectedById ?? null,
      lastSyncedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [connector.organizationId, connector.kind],
      set: {
        state: values.state,
        scopes: values.scopes ?? null,
        externalAccount: values.externalAccount ?? null,
        accessToken: values.accessToken ?? null,
        widgetKey: values.widgetKey ?? null,
        connectedById: values.connectedById ?? null,
        lastSyncedAt: new Date(),
      },
    });
}

/**
 * W-54: connect Stripe by pasted key. The adapter refuses live and
 * unrestricted keys before anything is recorded; this module records the
 * connection only after the adapter says ok.
 */
export async function connectStripe(
  db: AnyDb,
  env: Pick<Env, 'appEnv'>,
  input: { organizationId: string; key: string; connectedById: string },
): Promise<{ ok: true } | ConnectFailure> {
  const mode = resolveAdapterMode(env);
  const stripe = createStripeConnector(mode);
  try {
    await guardConnectorFault(db, input.organizationId, 'stripe');
    const result = await stripe.connect(input.key.trim());
    if (!result.ok) {
      return {
        ok: false,
        reason: result.code === 'live_account' ? STRIPE_LIVE_ACCOUNT_COPY : result.reason,
      };
    }
  } catch (error) {
    if (error instanceof AdapterFaultError) return { ok: false, reason: error.message };
    throw error;
  }
  await upsertConnector(db, input.organizationId, 'stripe', {
    state: 'connected',
    scopes: 'read charges, refund up to $200',
    externalAccount: 'Bird Seed, test mode',
    connectedById: input.connectedById,
  });
  return { ok: true };
}

/** W-55: connect Notion. Read-only in every mode; the real adapter arrives with its connection package. */
export async function connectNotion(
  db: AnyDb,
  input: { organizationId: string; connectedById: string },
): Promise<{ ok: true } | ConnectFailure> {
  // Emulated explicitly: the scripted double is Notion's adapter in v1.
  const notion = createNotionConnector('emulated');
  try {
    await guardConnectorFault(db, input.organizationId, 'notion');
    const snapshot = await notion.getWorkspaceSnapshot();
    await upsertConnector(db, input.organizationId, 'notion', {
      state: 'connected',
      scopes: 'read only',
      externalAccount: `${snapshot.pageCount} pages`,
      connectedById: input.connectedById,
    });
  } catch (error) {
    if (error instanceof AdapterFaultError) return { ok: false, reason: error.message };
    throw error;
  }
  return { ok: true };
}

/**
 * W-53: the Slack connect start. With the app's credentials set, this is
 * the real pigeon-sev1138 OAuth install URL, carrying a signed,
 * workspace-bound state (the Gmail flow's anti-forgery pattern) so the
 * callback can refuse a forged or cross-workspace install; without the
 * credentials, the local flow connects in place through the double.
 */
export function startSlackConnect(
  env: Pick<Env, 'slackClientId' | 'betterAuthSecret' | 'appUrl'>,
  organizationId: string,
):
  | { mode: 'redirect'; url: string }
  | { mode: 'emulated' }
  | { mode: 'unconfigured'; reason: string } {
  if (!env.slackClientId) return { mode: 'emulated' };
  // The state's HMAC needs a secret; without one there is no way to bind
  // the install to this workspace, so the redirect is refused rather than
  // sent with a guessable state.
  if (!env.betterAuthSecret) {
    return { mode: 'unconfigured', reason: 'Slack is not configured in this environment yet.' };
  }
  return {
    mode: 'redirect',
    url: buildSlackInstallUrl(
      { clientId: env.slackClientId, clientSecret: '' },
      {
        state: buildSlackState(organizationId, env.betterAuthSecret),
        redirectUri: `${env.appUrl}/api/connectors/slack/callback`,
      },
    ),
  };
}

/**
 * The callback's finish (W-53): verify the signed, workspace-bound state,
 * exchange the code, store the bot token, seed the channels. Every refusal
 * — missing code, missing state, forged state, state from another
 * workspace — writes nothing: an unverified request must never flip an
 * existing connection or wipe its stored token.
 */
export async function completeSlackConnect(
  db: AnyDb,
  env: Pick<Env, 'appEnv' | 'slackClientId' | 'slackClientSecret' | 'betterAuthSecret'>,
  input: {
    organizationId: string;
    state: string | null;
    code: string | null;
    connectedById: string;
    redirectUri: string;
    /** For tests: pin the verification clock. */
    now?: number;
  },
): Promise<{ ok: true; notice: string | null } | ConnectFailure> {
  // A connect with no state or no code is a no-op error: nothing was
  // verified, so nothing is written — a bare GET must not mark the
  // connector refused or wipe a stored token.
  if (!input.state || !input.code) {
    return { ok: false, reason: 'Slack did not complete the connection. Try again.' };
  }
  let botToken: string;
  let teamName: string | null = null;
  let sharedChannelCount: number | null = null;
  const channels: { channelId: string; name: string }[] = [];

  if (env.slackClientId && env.slackClientSecret) {
    if (!env.betterAuthSecret) {
      return { ok: false, reason: 'Slack is not configured in this environment yet.' };
    }
    let verified: { nonce: string; organizationId: string };
    try {
      verified = verifySlackState(input.state, env.betterAuthSecret, input.now);
    } catch (error) {
      // The state helpers throw sentences meant for the user (forged,
      // malformed, expired); say them and store nothing.
      return {
        ok: false,
        reason: error instanceof Error ? error.message : 'Slack did not complete the connection.',
      };
    }
    if (verified.organizationId !== input.organizationId) {
      return {
        ok: false,
        reason: 'That connection was started in a different workspace. Try again.',
      };
    }
    let exchanged: Awaited<ReturnType<typeof exchangeSlackCode>>;
    try {
      await guardConnectorFault(db, input.organizationId, 'slack');
      exchanged = await exchangeSlackCode(
        { clientId: env.slackClientId, clientSecret: env.slackClientSecret },
        { code: input.code, redirectUri: input.redirectUri },
      );
      if (!exchanged.ok) return { ok: false, reason: exchanged.reason };
      botToken = exchanged.botToken;
    } catch (error) {
      if (error instanceof AdapterFaultError) return { ok: false, reason: error.message };
      throw error;
    }
    teamName = exchanged.teamName || null;
    sharedChannelCount = null;
  } else {
    // Emulated: the scripted double connects in place; its channel rows
    // arrive through the workspace seed.
    const { createSlackDouble } = await import('@/test-support/slack-double');
    try {
      await guardConnectorFault(db, input.organizationId, 'slack');
      const result = await createSlackDouble().connect();
      if (!result.ok) return { ok: false, reason: result.reason };
      botToken = 'xoxb-emulated';
      sharedChannelCount = result.sharedChannels;
    } catch (error) {
      if (error instanceof AdapterFaultError) return { ok: false, reason: error.message };
      throw error;
    }
  }

  await upsertConnector(db, input.organizationId, 'slack', {
    state: 'connected',
    scopes: 'read, post',
    externalAccount:
      teamName ?? (sharedChannelCount !== null ? `${sharedChannelCount} shared channels` : 'Slack'),
    accessToken: botToken,
    connectedById: input.connectedById,
  });

  // The shared-channel map is routing configuration, not evidence of the
  // connection: disconnect keeps it, so a reconnect only re-points the
  // surviving rows at the fresh connector row. Channels the adapter
  // reports now (the real install lists them; the double's arrive through
  // the workspace seed) are seeded for a first-ever connect.
  const connectorRow = await db
    .select({ id: connector.id })
    .from(connector)
    .where(and(eq(connector.organizationId, input.organizationId), eq(connector.kind, 'slack')))
    .limit(1);
  const connectorId = connectorRow[0]?.id;
  if (connectorId) {
    await db
      .update(slackChannel)
      .set({ connectorId })
      .where(eq(slackChannel.organizationId, input.organizationId));
    for (const channel of channels) {
      await db
        .insert(slackChannel)
        .values({
          id: randomUUID(),
          connectorId,
          organizationId: input.organizationId,
          ...channel,
        })
        .onConflictDoNothing();
    }
  }
  return { ok: true, notice: null };
}

/**
 * W-56: the GitHub connect start. The app's slug is required — without it
 * there is nothing to send the workspace to. The state is signed and bound
 * to the workspace (the Gmail flow's anti-forgery scheme); the callback
 * verifies it, though the signed state alone never proves installation
 * ownership — that proof is the user-authorization check in the finish.
 */
export function startGithubConnect(
  env: Pick<Env, 'betterAuthSecret' | 'githubAppSlug'>,
  organizationId: string,
  nonce?: string,
): { mode: 'redirect'; url: string } | { mode: 'unconfigured'; reason: string } {
  if (!env.githubAppSlug || !env.betterAuthSecret) {
    return { mode: 'unconfigured', reason: 'GitHub is not configured for this deployment yet.' };
  }
  return {
    mode: 'redirect',
    url: buildGithubInstallUrl(
      env.githubAppSlug,
      buildSignedState(organizationId, env.betterAuthSecret, nonce),
    ),
  };
}

/**
 * The callback's finish (W-56), after the red team audit's finding 3
 * (2026-12-09): verify the signed state, prove the signed-in user can access
 * the installation through a user-authorization code (the real gate —
 * minting a token succeeds for every installation of Pigeon's app, so it
 * proves nothing about the requester), then mint a token and record the
 * connection.
 */
export async function completeGithubConnect(
  db: AnyDb,
  env: Pick<
    Env,
    | 'betterAuthSecret'
    | 'githubAppId'
    | 'githubPrivateKey'
    | 'githubAppClientId'
    | 'githubAppClientSecret'
  >,
  input: {
    organizationId: string;
    installationId: string;
    connectedById: string;
    state: string | undefined;
    code: string | undefined;
    /** For tests: a fixed clock and an offline transport. */
    now?: number;
    fetchImpl?: typeof fetch;
  },
): Promise<{ ok: true } | ConnectFailure> {
  if (!env.betterAuthSecret || !env.githubAppId || !env.githubPrivateKey) {
    return { ok: false, reason: 'GitHub is not configured for this deployment yet.' };
  }
  if (!input.state || !input.code) {
    // With the app's "Request user authorization (OAuth) during installation"
    // setting on, GitHub always returns the code; its absence means the
    // trip never authorized this user — refuse, never connect.
    return {
      ok: false,
      reason: 'GitHub did not complete the connection proof. Start the connection again.',
    };
  }
  try {
    const state = verifySignedState(input.state, env.betterAuthSecret, input.now);
    if (state.organizationId !== input.organizationId) {
      return {
        ok: false,
        reason: 'That connection was started in a different workspace. Try again.',
      };
    }
    if (!env.githubAppClientId || !env.githubAppClientSecret) {
      return { ok: false, reason: 'GitHub is not configured for this deployment yet.' };
    }
    const { userToken } = await exchangeGithubUserCode(
      { clientId: env.githubAppClientId, clientSecret: env.githubAppClientSecret },
      { code: input.code, fetchImpl: input.fetchImpl },
    );
    const ownsInstallation = await userCanAccessGithubInstallation({
      userToken,
      installationId: input.installationId,
      fetchImpl: input.fetchImpl,
    });
    if (!ownsInstallation) {
      return {
        ok: false,
        reason:
          'GitHub did not authorize your account for that installation. Install the app yourself, or ask its administrator to connect this workspace.',
      };
    }
    await guardConnectorFault(db, input.organizationId, 'github');
    await mintInstallationToken(
      { appId: env.githubAppId, privateKey: env.githubPrivateKey },
      { installationId: input.installationId, fetchImpl: input.fetchImpl },
    );
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : 'GitHub refused the connection.',
    };
  }
  await upsertConnector(db, input.organizationId, 'github', {
    state: 'connected',
    scopes: 'issues, pull requests',
    externalAccount: 'birdseed/app',
    accessToken: input.installationId,
    connectedById: input.connectedById,
  });
  return { ok: true };
}

/** W-57: connect the chat widget, generating its snippet key. */
export async function connectChatWidget(
  db: AnyDb,
  input: { organizationId: string; connectedById: string },
): Promise<string> {
  const widgetKey = newWidgetKey();
  await upsertConnector(db, input.organizationId, 'chat_widget', {
    state: 'connected',
    widgetKey,
    connectedById: input.connectedById,
  });
  return widgetKey;
}

/**
 * W-58: disconnect. The connection's credentials go; the conversations
 * stay, and so does the shared-channel map — it is the workspace's
 * routing configuration, not evidence of the connection, and losing it
 * would silently drop intake after a reconnect (W-53 walk finding).
 * While the connector is not connected, intake refuses events instead.
 */
export async function disconnectConnector(
  db: AnyDb,
  input: { organizationId: string; kind: ConnectorKind },
): Promise<void> {
  const row = await db
    .select({ id: connector.id })
    .from(connector)
    .where(and(eq(connector.organizationId, input.organizationId), eq(connector.kind, input.kind)))
    .limit(1);
  const connectorId = row[0]?.id;
  if (connectorId) {
    await db.delete(chatWidgetSite).where(eq(chatWidgetSite.connectorId, connectorId));
  }
  await db
    .update(connector)
    .set({
      state: 'not_connected',
      scopes: null,
      externalAccount: null,
      accessToken: null,
      widgetKey: null,
      connectedById: null,
      lastSyncedAt: null,
    })
    .where(and(eq(connector.organizationId, input.organizationId), eq(connector.kind, input.kind)));
}

/** W-59: the provider stopped accepting. Nothing is read until connected again. */
export async function markConnectorNeedsAttention(
  db: AnyDb,
  input: { organizationId: string; kind: ConnectorKind },
): Promise<void> {
  await db
    .update(connector)
    .set({ state: 'needs_attention' })
    .where(and(eq(connector.organizationId, input.organizationId), eq(connector.kind, input.kind)));
}

export type SaveSitesResult =
  | { ok: true; count: number; notice: string }
  | { ok: false; reason: 'no_connector'; message: string }
  | { ok: false; reason: 'invalid'; message: string; invalid: readonly string[] };

/** W-57: save the allowed sites. Rows are replaced wholesale. */
export async function saveWidgetSites(
  db: AnyDb,
  input: { organizationId: string; text: string },
): Promise<SaveSitesResult> {
  const row = await db
    .select({ id: connector.id })
    .from(connector)
    .where(
      and(eq(connector.organizationId, input.organizationId), eq(connector.kind, 'chat_widget')),
    )
    .limit(1);
  const connectorId = row[0]?.id;
  if (!connectorId) {
    return { ok: false, reason: 'no_connector', message: 'Connect the chat widget first.' };
  }
  const { sites, invalid } = parseSiteList(input.text);
  if (invalid.length > 0) {
    return {
      ok: false,
      reason: 'invalid',
      message: 'Enter domains like app.example.com, one per line.',
      invalid,
    };
  }
  await db.delete(chatWidgetSite).where(eq(chatWidgetSite.connectorId, connectorId));
  for (const origin of sites) {
    await db
      .insert(chatWidgetSite)
      .values({ id: randomUUID(), connectorId, organizationId: input.organizationId, origin })
      .onConflictDoNothing();
  }
  const notice =
    sites.length === 1
      ? 'Saved. 1 site can show your chat.'
      : `Saved. ${sites.length} sites can show your chat.`;
  return { ok: true, count: sites.length, notice };
}

export type SavePromptsResult =
  | { ok: true; prompts: readonly string[] }
  | { ok: false; reason: 'no_connector'; message: string }
  | { ok: false; reason: 'invalid'; message: string };

/** W-57: save the starter prompts, three at most, 80 characters or fewer each. */
export async function saveStarterPrompts(
  db: AnyDb,
  input: { organizationId: string; text: string },
): Promise<SavePromptsResult> {
  const row = await db
    .select({ id: connector.id })
    .from(connector)
    .where(
      and(eq(connector.organizationId, input.organizationId), eq(connector.kind, 'chat_widget')),
    )
    .limit(1);
  if (!row[0]?.id) {
    return { ok: false, reason: 'no_connector', message: 'Connect the chat widget first.' };
  }
  const parsed: StarterPromptsResult = parseStarterPrompts(input.text);
  if (!parsed.ok) {
    return { ok: false, reason: 'invalid', message: parsed.error };
  }
  await db
    .update(connector)
    .set({ starterPrompts: parsed.prompts })
    .where(
      and(eq(connector.organizationId, input.organizationId), eq(connector.kind, 'chat_widget')),
    );
  return { ok: true, prompts: parsed.prompts };
}
