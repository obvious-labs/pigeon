/**
 * The live connectors the flocks edges use, built here (core) because the
 * boundary rule lets core call integrations and keeps the app actions
 * free of provider imports. Tests pass their own doubles instead.
 */
import { getEnv, type Env } from '@/env';
import { getConnector } from '@/data-access/setup';
import type { AnyDb } from '@/data-access/types';
import { createGithubConnector } from '@/integrations/github';
import { createGmailConnector } from '@/integrations/gmail';
import { createSlackConnector } from '@/integrations/slack';
import { resolveAdapterMode } from '@/integrations/modes';
import type { GithubConnector } from '@/integrations/github/types';
import type { SlackConnector } from '@/integrations/slack/types';
import type { GmailConnector } from '@/integrations/gmail/types';
import { AdapterNotImplementedError } from '@/integrations/errors';
import { ensureFreshGmailToken } from '../connectors/gmail-token';

export interface FlockLiveConnectors {
  delivery: { slack?: SlackConnector; gmail?: GmailConnector };
}

/**
 * The delivery connectors a signed-in edge uses against the live providers.
 * GitHub is not here: its installation id is a per-workspace credential, so
 * the workspace's connector is built on demand with
 * `githubConnectorForWorkspace` — a missing connection is a refusal on the
 * action, not a crash. Gmail is the same (E-1): its consent token is a
 * per-workspace credential, built on demand with
 * `gmailConnectorForWorkspace`; only Slack's bot token is global.
 */
export function flockLiveConnectors(): FlockLiveConnectors {
  const mode = resolveAdapterMode(getEnv());
  return {
    delivery: {
      slack: createSlackConnector(mode),
    },
  };
}

/**
 * The workspace's GitHub connector: in emulated mode the scripted double;
 * in a real mode, built from the stored connection (its installation id) —
 * or null when this workspace has none. A missing connection is a refusal
 * on the action, not a crash.
 */
export async function githubConnectorForWorkspace(
  db: AnyDb,
  env: Pick<Env, 'appEnv' | 'githubAppId' | 'githubPrivateKey'>,
  organizationId: string,
): Promise<GithubConnector | null> {
  const mode = resolveAdapterMode(env);
  if (mode === 'emulated') return createGithubConnector(mode);
  const row = await getConnector(db, { organizationId, kind: 'github' });
  if (!row || row.state !== 'connected' || !row.accessToken) return null;
  return createGithubConnector(mode, undefined, {
    installationId: row.accessToken,
    appId: env.githubAppId,
    privateKey: env.githubPrivateKey,
  });
}

/**
 * The workspace's Gmail connector (E-1, E-2): built from the stored consent
 * token — refreshed through the row's refresh token when it has aged out —
 * or undefined when this workspace has none. Emulated mode runs the scripted
 * double, but only when the workspace actually holds a connected Gmail row:
 * a workspace without one must fall to the caller's next channel, not ride
 * a connector it never connected. The undefined return is the caller's
 * honest fallback signal, never a crash: a note to a person whose channel
 * has no Gmail connection is the K-11 partial case, worded in the ledger.
 */
export async function gmailConnectorForWorkspace(
  db: AnyDb,
  organizationId: string,
): Promise<GmailConnector | undefined> {
  const mode = resolveAdapterMode(getEnv());
  const row = await getConnector(db, { organizationId, kind: 'gmail' });
  if (!row || row.state !== 'connected') return undefined;
  if (mode === 'emulated') return createGmailConnector(mode);
  const accessToken = await ensureFreshGmailToken(db, row);
  if (!accessToken) return undefined;
  return createGmailConnector(mode, undefined, { accessToken });
}

/**
 * The connectors the flock-landings cron uses (decision 0008). The cron
 * sweeps every workspace, and GitHub's installation id and Gmail's consent
 * token are both per-workspace credentials, so no single connector fits the
 * sweep — the route builds one per workspace with `githubConnectorForWorkspace`
 * and `gmailConnectorForWorkspace`. Only Slack's bot token is global, so it
 * is built here once; an unimplemented one is a skip, not an error. The
 * route opens the handle and passes it in: core receives the database, it
 * never reaches for the global `getDb()`.
 */
export interface FlockLandingsWiring {
  /** Builds the workspace's GitHub connector, or null when it has none. */
  githubConnectorForWorkspace(organizationId: string): Promise<GithubConnector | null>;
  /** Builds the workspace's Gmail connector, or undefined when it has none (E-1). */
  gmailConnectorForWorkspace(organizationId: string): Promise<GmailConnector | undefined>;
  delivery: { slack?: SlackConnector };
}

export function flockLandingsConnectors(db: AnyDb): FlockLandingsWiring {
  const mode = resolveAdapterMode(getEnv());
  let slack: SlackConnector | undefined;
  try {
    slack = createSlackConnector(mode);
  } catch (error) {
    if (!(error instanceof AdapterNotImplementedError)) throw error;
  }
  return {
    githubConnectorForWorkspace: (organizationId) =>
      githubConnectorForWorkspace(db, getEnv(), organizationId),
    gmailConnectorForWorkspace: (organizationId) => gmailConnectorForWorkspace(db, organizationId),
    delivery: { slack },
  };
}
