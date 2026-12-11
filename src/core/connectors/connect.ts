/**
 * The connectors' connect, disconnect and manage flows (W-52..W-59). Every
 * provider call goes through the integrations layer's mode dispatch — never
 * a direct SDK call — and the scripted doubles are the default mode. The
 * module owns rows in the connector table; the page's loader (./page) only
 * reads.
 */
import { randomUUID } from 'node:crypto';

import type { AnyDb } from '@/data-access/types';
import {
  addConnectorVote,
  deleteWidgetSites,
  getConnectorIdByKind,
  markConnectorNeedsAttention as markConnectorRowNeedsAttention,
  repointSlackChannels,
  replaceWidgetSites,
  resetConnectorToDisconnected,
  setConnectorStarterPrompts,
} from '@/data-access/connectors';
import { getSlackChannel } from '@/data-access/slack-intake';
import type { Env } from '@/env';
import { isDeployedEnv, resolveAdapterMode } from '@/integrations/modes';
import { AdapterFaultError } from '@/integrations/faults';
import { createStripeConnector } from '@/integrations/stripe';
import { STRIPE_LIVE_ACCOUNT_COPY } from '@/integrations/stripe/keys';
import { createNotionConnector } from '@/integrations/notion';
import {
  buildNotionAuthorizeUrl,
  exchangeNotionCode,
  countSharedNotionPages,
} from '@/integrations/notion/real';
import {
  SlackStateError,
  buildSlackInstallUrl,
  buildSlackState,
  getSlackChannelInfo,
  verifySlackState,
} from '@/integrations/slack/real';
import { connectSlackAccount, type SlackConnectExchange } from '@/integrations/slack';
import { recordSecurityEvent } from '@/data-access/security-events';
import { connectorEventDetail } from '@/core/security/events';
import { buildGithubInstallUrl, mintInstallationToken } from '@/integrations/github/real';
import {
  accessibleGithubInstallation,
  buildGithubUserAuthUrl,
  exchangeGithubUserCode,
  listUserInstallations,
  type GithubUserInstallation,
} from '@/integrations/github/oauth';
import { DeadlineError } from '@/integrations/deadline';
import { SignedStateError, buildSignedState, verifySignedState } from '@/integrations/signed-state';
import {
  NEST_KEYS,
  NOTION_NOT_AVAILABLE_COPY,
  parseSiteList,
  parseStarterPrompts,
  SLACK_NOT_CONFIGURED_COPY,
  type StarterPromptsResult,
} from './copy';
import type { ConnectorKind } from './copy';
import { readConnectedSlackCredentials, saveConnectedConnector } from './credentials';
import { CredentialDecryptionError } from './crypto';
import { takeConnectorFault } from './connector-faults';
import { CONNECT_WRONG_WORKSPACE, connectIncompleteWords } from '../shared/error-words';

/** The widget's snippet key: 24 hex characters, unguessable in a URL. */
function newWidgetKey(): string {
  return randomUUID().replaceAll('-', '');
}

type ConnectFailure = {
  ok: false;
  reason: string;
  /** Stable, non-secret failure code (the github flow logs and redirects with it). */ code?: string;
};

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
  const fault = takeConnectorFault(kind);
  if (fault) {
    await markConnectorRowNeedsAttention(db, organizationId, kind);
    throw new AdapterFaultError(fault);
  }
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
    await saveConnectedConnector(db, input.organizationId, 'stripe', {
      state: 'connected',
      scopes: 'read charges, refund up to $200',
      // Decision D-1: the account name the adapter just proved off
      // GET /v1/account (the double answers its scripted name in emulated
      // mode) — never a blank or fabricated name.
      externalAccount: result.accountName,
      // Decision 0025's follow-up: the validated restricted test key is the
      // credential the real-mode connector lookup reads (the same seam the
      // adapter's connect() just proved works). It lives in the row's
      // accessToken column, read only by Ami's charge list; it is never
      // logged, echoed in a response, or included in an error message.
      accessToken: input.key.trim(),
      connectedById: input.connectedById,
    });
  } catch (error) {
    if (error instanceof AdapterFaultError) return { ok: false, reason: error.message };
    throw error;
  }
  return { ok: true };
}

/**
 * W-55: connect Notion (decision 0019). The connect start hands the browser
 * to Notion's OAuth authorization page with a signed, workspace-bound state
 * (the GitHub flow's anti-forgery pattern); the callback verifies it,
 * exchanges the code, counts the pages shared with the integration through
 * the read-only search endpoint, and stores the token. Without the app's
 * credentials a deployed environment refuses honestly with the decision
 * 0017 words; sandboxes and CI keep the emulated double.
 */
export function startNotionConnect(
  env: Pick<Env, 'notionClientId' | 'betterAuthSecret' | 'appUrl'>,
  organizationId: string,
  nonce?: string,
): { mode: 'redirect'; url: string } | { mode: 'unconfigured'; reason: string } {
  if (!env.notionClientId || !env.betterAuthSecret) {
    return { mode: 'unconfigured', reason: NOTION_NOT_AVAILABLE_COPY };
  }
  return {
    mode: 'redirect',
    url: buildNotionAuthorizeUrl(
      { clientId: env.notionClientId, clientSecret: '' },
      {
        state: buildSignedState(organizationId, env.betterAuthSecret, nonce),
        redirectUri: `${env.appUrl}/api/connectors/notion/callback`,
      },
    ),
  };
}

/**
 * The callback's finish (W-55, decision 0019): verify the signed,
 * workspace-bound state, exchange the code, count the shared pages through
 * the read-only search endpoint, and store the token. Every refusal —
 * missing code, forged state, state from another workspace — writes
 * nothing, exactly like the Slack and GitHub flows. The page count lands
 * on the row's externalAccount ("142 pages") and the upsert stamps
 * lastSyncedAt, so the card shows both from the row.
 */
export async function completeNotionConnect(
  db: AnyDb,
  env: Pick<Env, 'appEnv' | 'notionClientId' | 'notionClientSecret' | 'betterAuthSecret'>,
  input: {
    organizationId: string;
    state: string | null;
    code: string | null;
    connectedById: string;
    redirectUri: string;
    /** For tests: pin the verification clock and run the exchange offline. */
    now?: number;
    fetchImpl?: typeof fetch;
  },
): Promise<{ ok: true } | ConnectFailure> {
  // Decision 0016's gate, narrowed by 0018: a deployed environment without
  // the app's credentials refuses before anything is exchanged, so a
  // forged direct hit on the callback can no more reach the emulated
  // exchange than the Connect button can. With credentials set, the real
  // flow runs on every environment.
  if ((!env.notionClientId || !env.notionClientSecret) && isDeployedEnv(env.appEnv)) {
    return { ok: false, reason: NOTION_NOT_AVAILABLE_COPY };
  }
  // A connect with no state or no code is a no-op error: nothing was
  // verified, so nothing is written — a bare GET must not mark the
  // connector refused or wipe a stored token.
  if (!input.state || !input.code) {
    return { ok: false, reason: connectIncompleteWords('Notion') };
  }
  if (!env.betterAuthSecret) {
    return { ok: false, reason: 'Notion is not configured in this environment yet.' };
  }
  let verified: { nonce: string; organizationId: string };
  try {
    verified = verifySignedState(input.state, env.betterAuthSecret, input.now);
  } catch (error) {
    // The state helpers throw sentences meant for the user (forged,
    // malformed, expired); say them and store nothing.
    return {
      ok: false,
      reason: error instanceof Error ? error.message : 'Notion did not complete the connection.',
    };
  }
  if (verified.organizationId !== input.organizationId) {
    return {
      ok: false,
      reason: CONNECT_WRONG_WORKSPACE,
    };
  }
  if (!env.notionClientId || !env.notionClientSecret) {
    return { ok: false, reason: 'Notion is not configured in this environment yet.' };
  }
  try {
    await guardConnectorFault(db, input.organizationId, 'notion');
    const exchanged = await exchangeNotionCode(
      { clientId: env.notionClientId, clientSecret: env.notionClientSecret },
      { code: input.code, redirectUri: input.redirectUri, fetchImpl: input.fetchImpl },
    );
    if (!exchanged.ok) return { ok: false, reason: exchanged.reason };
    const { pageCount } = await countSharedNotionPages({
      accessToken: exchanged.accessToken,
      fetchImpl: input.fetchImpl,
    });
    await saveConnectedConnector(db, input.organizationId, 'notion', {
      state: 'connected',
      scopes: 'read only',
      externalAccount: `${pageCount} pages`,
      accessToken: exchanged.accessToken,
      connectedById: input.connectedById,
    });
  } catch (error) {
    if (error instanceof AdapterFaultError) return { ok: false, reason: error.message };
    throw error;
  }
  return { ok: true };
}

/**
 * W-55: connect Notion through its read-only double on CI and sandboxes
 * (decision 0008's environment matrix). Deployed environments never reach
 * this path: the connect start redirects to Notion's OAuth page when the
 * app's credentials are set (startNotionConnect) and the callback refuses
 * honestly when they are not (completeNotionConnect).
 */
export async function connectNotion(
  db: AnyDb,
  env: Pick<Env, 'appEnv'>,
  input: { organizationId: string; connectedById: string },
): Promise<{ ok: true } | ConnectFailure> {
  if (isDeployedEnv(env.appEnv)) {
    return { ok: false, reason: NOTION_NOT_AVAILABLE_COPY };
  }
  // Emulated explicitly: the scripted double is Notion's adapter in v1.
  const notion = createNotionConnector('emulated');
  try {
    await guardConnectorFault(db, input.organizationId, 'notion');
    const snapshot = await notion.getWorkspaceSnapshot();
    await saveConnectedConnector(db, input.organizationId, 'notion', {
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
 * credentials, the local flow connects in place through the double. A
 * deployed environment refuses instead (decision 0016): the double
 * must never stand in for a real connection on preview or production.
 */
export function startSlackConnect(
  env: Pick<Env, 'appEnv' | 'slackClientId' | 'betterAuthSecret' | 'appUrl'>,
  organizationId: string,
):
  | { mode: 'redirect'; url: string }
  | { mode: 'emulated' }
  | { mode: 'unconfigured'; reason: string } {
  if (!env.slackClientId) {
    if (isDeployedEnv(env.appEnv)) {
      return { mode: 'unconfigured', reason: SLACK_NOT_CONFIGURED_COPY };
    }
    return { mode: 'emulated' };
  }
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
  // The second gate (decision 0016): a deployed environment without
  // the app's credentials refuses before anything is exchanged, so a
  // forged direct hit on the callback (state and code hand-picked) can
  // no more reach the emulated exchange than the Connect button can.
  if ((!env.slackClientId || !env.slackClientSecret) && isDeployedEnv(env.appEnv)) {
    return { ok: false, code: 'not_configured', reason: SLACK_NOT_CONFIGURED_COPY };
  }
  // A connect with no state or no code is a no-op error: nothing was
  // verified, so nothing is written — a bare GET must not mark the
  // connector refused or wipe a stored token.
  if (!input.state || !input.code) {
    return { ok: false, code: 'incomplete', reason: connectIncompleteWords('Slack') };
  }

  if (env.slackClientId && env.slackClientSecret) {
    if (!env.betterAuthSecret) {
      return {
        ok: false,
        code: 'not_configured',
        reason: 'Slack is not configured in this environment yet.',
      };
    }
    let verified: { nonce: string; organizationId: string };
    try {
      verified = verifySlackState(input.state, env.betterAuthSecret, input.now);
    } catch (error) {
      // The state helpers throw SlackStateErrors carrying a stable code
      // alongside sentences meant for the user (forged, malformed,
      // expired); say the sentence, name the step, store nothing.
      if (error instanceof SlackStateError) {
        return { ok: false, code: error.code, reason: error.message };
      }
      return {
        ok: false,
        code: 'state_invalid',
        reason: error instanceof Error ? error.message : 'Slack did not complete the connection.',
      };
    }
    if (verified.organizationId !== input.organizationId) {
      return {
        ok: false,
        code: 'wrong_workspace',
        reason: CONNECT_WRONG_WORKSPACE,
      };
    }
  }
  let connect: SlackConnectExchange;
  try {
    await guardConnectorFault(db, input.organizationId, 'slack');
    connect = await connectSlackAccount(env, {
      code: input.code,
      redirectUri: input.redirectUri,
    });
  } catch (error) {
    if (error instanceof AdapterFaultError) {
      return { ok: false, code: 'fault_armed', reason: error.message };
    }
    throw error;
  }
  if (!connect.ok) return { ok: false, code: 'exchange_failed', reason: connect.reason };
  const { botToken, teamName, sharedChannelCount } = connect;

  await saveConnectedConnector(db, input.organizationId, 'slack', {
    state: 'connected',
    scopes: 'read, post',
    externalAccount:
      teamName ?? (sharedChannelCount !== null ? `${sharedChannelCount} shared channels` : 'Slack'),
    accessToken: botToken,
    connectedById: input.connectedById,
  });

  // The shared-channel map is routing configuration, not evidence of the
  // connection: disconnect keeps it, so a reconnect only re-points the
  // surviving rows at the fresh connector row. Channels the exchange
  // reports now (the real install lists the bot's channels with
  // the fresh token; the double's arrive through the workspace seed) are
  // seeded for a first-ever connect. The re-point and the seed inserts
  // commit together (W-53): a crash between them would leave intake
  // reading half a routing map.
  const connectorId = await getConnectorIdByKind(db, input.organizationId, 'slack');
  if (connectorId) {
    await repointSlackChannels(db, {
      organizationId: input.organizationId,
      connectorId,
      channels: connect.channels,
    });
  }
  return { ok: true, notice: null };
}

/**
 * A bot joined a Slack channel after the connect (member_joined_channel):
 * map the channel for the workspace whose bot token can see it,
 * so channels joined later route like the ones the connect listed. The
 * channel map is the one unscoped table — the channel names no workspace —
 * so each connected workspace's token arbitrates: the conversations.info
 * that answers claims the channel. A channel already in the map (the
 * normal case) is deduped before any Slack call, and a channel no
 * connected workspace can see stays unmapped: intake still answers it
 * unknown_channel, never a guess.
 */
export async function mapJoinedSlackChannel(
  db: AnyDb,
  input: { channelId: string; fetchImpl?: typeof fetch },
): Promise<{ action: 'mapped' | 'already_mapped' | 'unclaimed' }> {
  const existing = await getSlackChannel(db, input.channelId);
  if (existing) {
    return { action: 'already_mapped' };
  }
  const candidates = await readConnectedSlackCredentials(db);
  for (const candidate of candidates) {
    try {
      const info = await getSlackChannelInfo({
        botToken: candidate.accessToken,
        channelId: input.channelId,
        fetchImpl: input.fetchImpl,
      });
      if (!info.ok) continue;
      // repointSlackChannels re-points the workspace's surviving rows at its
      // own connector row — a no-op for rows already there — and inserts the
      // new channel, deduped by the map's unique index, in one transaction.
      await repointSlackChannels(db, {
        organizationId: candidate.organizationId,
        connectorId: candidate.id,
        channels: [{ channelId: input.channelId, name: info.name }],
      });
      return { action: 'mapped' };
    } catch (error) {
      if (error instanceof CredentialDecryptionError) {
        console.error('slack channel probe: credential decryption failed', {
          organizationId: error.organizationId,
          kind: error.kind,
          reason: error.reason,
        });
        continue;
      }
      console.error(
        `slack channel probe: workspace ${candidate.organizationId} failed; skipping.`,
        error,
      );
    }
  }
  return { action: 'unclaimed' };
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
 * The user-authorization exchange, the proof step every callback return
 * shape shares: a user code the signed-in person just
 * consented with. Its absence is the one thing a forged or stateless return
 * can never supply.
 */
async function exchangeGithubProof(
  env: Pick<Env, 'githubAppClientId' | 'githubAppClientSecret'>,
  code: string,
  fetchImpl?: typeof fetch,
): Promise<{ ok: true; userToken: string } | ConnectFailure> {
  if (!env.githubAppClientId || !env.githubAppClientSecret) {
    return {
      ok: false,
      code: 'not_configured_oauth_client',
      reason: 'GitHub is not configured for this deployment yet.',
    };
  }
  try {
    const { userToken } = await exchangeGithubUserCode(
      { clientId: env.githubAppClientId, clientSecret: env.githubAppClientSecret },
      { code, fetchImpl },
    );
    return { ok: true, userToken };
  } catch (error) {
    if (error instanceof DeadlineError) {
      return { ok: false, code: 'user_code_exchange_timeout', reason: error.message };
    }
    return {
      ok: false,
      code: 'user_code_exchange_failed',
      reason: error instanceof Error ? error.message : 'GitHub refused the user authorization.',
    };
  }
}

/**
 * The tail every return shape shares once the user token exists: prove the
 * person can access the installation (GET /user/installations — the real
 * gate; minting a token succeeds for every installation of Pigeon's app),
 * mint, and record the connection with the account GitHub actually named.
 */
async function recordGithubConnection(
  db: AnyDb,
  env: Pick<Env, 'githubAppId' | 'githubPrivateKey'>,
  input: {
    organizationId: string;
    installationId: string;
    userToken: string;
    connectedById: string;
    fetchImpl?: typeof fetch;
  },
): Promise<{ ok: true; accountLogin: string | null } | ConnectFailure> {
  // The mint needs the app's credentials; every caller gates them too, but
  // the helper owns its own proof since Env types them optional.
  if (!env.githubAppId || !env.githubPrivateKey) {
    return {
      ok: false,
      code: 'not_configured_app',
      reason: 'GitHub is not configured for this deployment yet.',
    };
  }
  let accountLogin: string | null = null;
  try {
    const access = await accessibleGithubInstallation({
      userToken: input.userToken,
      installationId: input.installationId,
      fetchImpl: input.fetchImpl,
    });
    if (!access.accessible) {
      return {
        ok: false,
        code: 'installation_not_listed',
        reason:
          'GitHub did not authorize your account for that installation. Install the app yourself, or ask its administrator to connect this workspace.',
      };
    }
    accountLogin = access.accountLogin;
  } catch (error) {
    if (error instanceof DeadlineError) {
      return { ok: false, code: 'installation_check_timeout', reason: error.message };
    }
    return {
      ok: false,
      code: 'installation_check_failed',
      reason: error instanceof Error ? error.message : 'GitHub refused the installation check.',
    };
  }
  try {
    await guardConnectorFault(db, input.organizationId, 'github');
    await mintInstallationToken(
      { appId: env.githubAppId, privateKey: env.githubPrivateKey },
      { installationId: input.installationId, fetchImpl: input.fetchImpl },
    );
  } catch (error) {
    if (error instanceof AdapterFaultError) {
      return { ok: false, code: 'fault_armed', reason: error.message };
    }
    if (error instanceof DeadlineError) {
      return { ok: false, code: 'installation_token_mint_timeout', reason: error.message };
    }
    return {
      ok: false,
      code: 'installation_token_mint_failed',
      reason: error instanceof Error ? error.message : 'GitHub refused the connection.',
    };
  }
  await saveConnectedConnector(db, input.organizationId, 'github', {
    state: 'connected',
    scopes: 'issues, pull requests',
    // The installation's real account login — what GitHub named at connect
    // time. When GitHub's response somehow carries no login, the honest
    // fallback names the installation itself, never a fictional repo.
    externalAccount:
      accountLogin === null ? `GitHub installation ${input.installationId}` : accountLogin,
    accessToken: input.installationId,
    connectedById: input.connectedById,
  });
  return { ok: true, accountLogin };
}

/**
 * The callback's finish (W-56), after the red team audit's finding 3
 * (2026-12-09): verify the signed state, prove the signed-in user can access
 * the installation through a user-authorization code (the real gate —
 * minting a token succeeds for every installation of Pigeon's app, so it
 * proves nothing about the requester), then mint a token and record the
 * connection.
 *
 * Every refusal carries a stable, non-secret `code` alongside the user
 * sentence. Run 4 (2026-12-09) could not tell which post-exchange step
 * failed in production — the callback degraded every path to the same
 * generic banner and logged nothing — so the codes exist to name the
 * failing step in the next run's logs and callback URL.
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
    return {
      ok: false,
      code: 'not_configured_app',
      reason: 'GitHub is not configured for this deployment yet.',
    };
  }
  if (!input.state || !input.code) {
    // With the app's "Request user authorization (OAuth) during installation"
    // setting on, GitHub always returns the code; its absence means the
    // trip never authorized this user — refuse, never connect.
    return {
      ok: false,
      code: 'missing_proof',
      reason: 'GitHub did not complete the connection proof. Start the connection again.',
    };
  }
  try {
    const state = verifySignedState(input.state, env.betterAuthSecret, input.now);
    if (state.organizationId !== input.organizationId) {
      return {
        ok: false,
        code: 'state_workspace_mismatch',
        reason: CONNECT_WRONG_WORKSPACE,
      };
    }
  } catch (error) {
    // The state helpers throw SignedStateErrors with sentences meant for
    // the user (forged, malformed, expired); say them and store nothing.
    if (error instanceof SignedStateError) {
      return { ok: false, code: error.code, reason: error.message };
    }
    throw error;
  }
  const proof = await exchangeGithubProof(env, input.code, input.fetchImpl);
  if (!proof.ok) return proof;
  const recorded = await recordGithubConnection(db, env, {
    organizationId: input.organizationId,
    installationId: input.installationId,
    userToken: proof.userToken,
    connectedById: input.connectedById,
    fetchImpl: input.fetchImpl,
  });
  if (!recorded.ok) return recorded;
  return { ok: true };
}

/**
 * The "Use an existing installation" start.
 * When the organization already has the app installed, GitHub's install
 * page offers only a stateless Configure link — the installations/new trip
 * can never return, and the connect dead-ends at Not connected (the build
 * owner's Dec 10 production report). This path runs the plain
 * user-authorization trip instead: /login/oauth/authorize with Pigeon's
 * signed state, back through the same callback, which picks the
 * installation from GET /user/installations. It needs no app-settings
 * change beyond the callback URL the install flow already requires.
 */
export function startGithubExistingConnect(
  env: Pick<Env, 'appUrl' | 'betterAuthSecret' | 'githubAppClientId' | 'githubAppClientSecret'>,
  organizationId: string,
  nonce?: string,
): { mode: 'redirect'; url: string } | { mode: 'unconfigured'; reason: string } {
  if (!env.githubAppClientId || !env.githubAppClientSecret || !env.betterAuthSecret) {
    return { mode: 'unconfigured', reason: 'GitHub is not configured for this deployment yet.' };
  }
  return {
    mode: 'redirect',
    url: buildGithubUserAuthUrl(
      env.githubAppClientId,
      `${env.appUrl}/api/connectors/github/callback`,
      buildSignedState(organizationId, env.betterAuthSecret, nonce),
    ),
  };
}

/**
 * The existing-installation trip's finish: verify the signed state
 * exactly like the install trip, exchange the user code, and pick the
 * installation from GET /user/installations. One installation is the one;
 * none or several are refused honestly — the flow never guesses which
 * installation belongs to this workspace. The single installation still
 * goes through the shared access check and token mint.
 */
export async function completeGithubExistingConnect(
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
    connectedById: string;
    state: string | undefined;
    code: string | undefined;
    /** For tests: a fixed clock and an offline transport. */
    now?: number;
    fetchImpl?: typeof fetch;
  },
): Promise<{ ok: true } | ConnectFailure> {
  if (!env.betterAuthSecret || !env.githubAppId || !env.githubPrivateKey) {
    return {
      ok: false,
      code: 'not_configured_app',
      reason: 'GitHub is not configured for this deployment yet.',
    };
  }
  if (!input.state || !input.code) {
    return {
      ok: false,
      code: 'missing_proof',
      reason: 'GitHub did not complete the connection proof. Start the connection again.',
    };
  }
  try {
    const state = verifySignedState(input.state, env.betterAuthSecret, input.now);
    if (state.organizationId !== input.organizationId) {
      return {
        ok: false,
        code: 'state_workspace_mismatch',
        reason: CONNECT_WRONG_WORKSPACE,
      };
    }
  } catch (error) {
    if (error instanceof SignedStateError) {
      return { ok: false, code: error.code, reason: error.message };
    }
    throw error;
  }
  const proof = await exchangeGithubProof(env, input.code, input.fetchImpl);
  if (!proof.ok) return proof;
  let installations: GithubUserInstallation[];
  try {
    installations = await listUserInstallations({
      userToken: proof.userToken,
      fetchImpl: input.fetchImpl,
    });
  } catch (error) {
    if (error instanceof DeadlineError) {
      return { ok: false, code: 'installation_check_timeout', reason: error.message };
    }
    return {
      ok: false,
      code: 'installation_check_failed',
      reason: error instanceof Error ? error.message : 'GitHub refused the installation check.',
    };
  }
  if (installations.length === 0) {
    return {
      ok: false,
      code: 'no_usable_installation',
      reason:
        'GitHub authorized your account, but it can reach no installation of this app. Install the app on your organization, then connect again.',
    };
  }
  if (installations.length > 1) {
    return {
      ok: false,
      code: 'ambiguous_installation',
      reason:
        'Your GitHub account can reach more than one installation of this app, so the one for this workspace cannot be chosen automatically. Sign in to GitHub as the organization’s administrator and connect again.',
    };
  }
  const recorded = await recordGithubConnection(db, env, {
    organizationId: input.organizationId,
    installationId: String(installations[0]!.id),
    userToken: proof.userToken,
    connectedById: input.connectedById,
    fetchImpl: input.fetchImpl,
  });
  if (!recorded.ok) return recorded;
  return { ok: true };
}

/**
 * The update-shaped authorization return. When someone with an
 * existing installation changes its access, GitHub re-prompts the
 * authorization and returns installation_id + code — but no state of ours
 * (there is no state to echo on a trip the person did not start from
 * Pigeon). The workspace comes from the signed-in session; the
 * user-authorization code plus the /user/installations check are the
 * proof. A return without the code is refused: it cannot be verified, and
 * the Connectors page says so (the unverified_return words).
 */
export async function completeGithubConnectUpdate(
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
    code: string | undefined;
    fetchImpl?: typeof fetch;
  },
): Promise<{ ok: true } | ConnectFailure> {
  if (!env.betterAuthSecret || !env.githubAppId || !env.githubPrivateKey) {
    return {
      ok: false,
      code: 'not_configured_app',
      reason: 'GitHub is not configured for this deployment yet.',
    };
  }
  if (!input.code) {
    return {
      ok: false,
      code: 'unverified_return',
      reason:
        'GitHub sent you back without the authorization proof Pigeon requires, so nothing was verified. Start the connection again from GitHub’s card.',
    };
  }
  const proof = await exchangeGithubProof(env, input.code, input.fetchImpl);
  if (!proof.ok) return proof;
  const recorded = await recordGithubConnection(db, env, {
    organizationId: input.organizationId,
    installationId: input.installationId,
    userToken: proof.userToken,
    connectedById: input.connectedById,
    fetchImpl: input.fetchImpl,
  });
  if (!recorded.ok) return recorded;
  return { ok: true };
}

/** W-57: connect the chat widget, generating its snippet key. */
export async function connectChatWidget(
  db: AnyDb,
  input: { organizationId: string; connectedById: string },
): Promise<string> {
  const widgetKey = newWidgetKey();
  await saveConnectedConnector(db, input.organizationId, 'chat_widget', {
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
  input: { organizationId: string; kind: ConnectorKind; actorUserId?: string },
): Promise<void> {
  const connectorId = await getConnectorIdByKind(db, input.organizationId, input.kind);
  // The disconnect writes and the security log's line (issue #331) commit
  // together: a disconnect that fails to record leaves the connector
  // connected.
  await db.transaction(async (tx) => {
    if (connectorId) {
      await deleteWidgetSites(tx, connectorId);
    }
    await resetConnectorToDisconnected(tx, input.organizationId, input.kind);
    await recordSecurityEvent(tx, {
      organizationId: input.organizationId,
      action: 'connector_disconnected',
      detail: connectorEventDetail(input.kind, 'disconnected'),
      actorUserId: input.actorUserId ?? null,
    });
  });
}

/** W-59: the provider stopped accepting. Nothing is read until connected again. */
export async function markConnectorNeedsAttention(
  db: AnyDb,
  input: { organizationId: string; kind: ConnectorKind; actorUserId?: string },
): Promise<void> {
  // The state write and the security log's revocation line (issue #331)
  // commit together: a revocation that fails to record never marks.
  await db.transaction(async (tx) => {
    await markConnectorRowNeedsAttention(tx, input.organizationId, input.kind);
    await recordSecurityEvent(tx, {
      organizationId: input.organizationId,
      action: 'connector_revoked',
      detail: connectorEventDetail(input.kind, 'revoked'),
      actorUserId: input.actorUserId ?? null,
    });
  });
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
  const connectorId = await getConnectorIdByKind(db, input.organizationId, 'chat_widget');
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
  // W-57: the sites are replaced wholesale — the delete and the reinserts
  // commit together, so a crash can never leave the widget with no allow
  // list (a visitor mid-chat would be locked out).
  await replaceWidgetSites(db, {
    organizationId: input.organizationId,
    connectorId,
    origins: sites,
  });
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
  const connectorId = await getConnectorIdByKind(db, input.organizationId, 'chat_widget');
  if (!connectorId) {
    return { ok: false, reason: 'no_connector', message: 'Connect the chat widget first.' };
  }
  const parsed: StarterPromptsResult = parseStarterPrompts(input.text);
  if (!parsed.ok) {
    return { ok: false, reason: 'invalid', message: parsed.error };
  }
  await setConnectorStarterPrompts(db, input.organizationId, parsed.prompts);
  return { ok: true, prompts: parsed.prompts };
}

/**
 * Cast the signed-in person's one "I want this" vote for a nest connector
 * (CK-3). The vote row is the only thing the counts on the nest and the
 * changelog display. An unknown key is a programming error, so it throws
 * rather than vanishing into a no-op; the database's unique index makes a
 * double vote impossible either way.
 */
export async function castNestVote(
  db: AnyDb,
  input: { personId: string; connectorKey: string },
): Promise<void> {
  if (!(NEST_KEYS as readonly string[]).includes(input.connectorKey)) {
    throw new Error(`Unknown nest connector: ${input.connectorKey}`);
  }
  await addConnectorVote(db, input);
}
