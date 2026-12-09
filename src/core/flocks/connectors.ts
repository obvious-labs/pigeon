/**
 * The live connectors the flocks edges use, built here (core) because the
 * boundary rule lets core call integrations and keeps the app actions
 * free of provider imports. Tests pass their own doubles instead.
 */
import { getEnv, type Env } from '@/env';
import { getConnector } from '@/data-access/setup';
import type { AnyDb } from '@/data-access/types';
import { createGithubConnector } from '@/integrations/github';
import { createEmailConnector } from '@/integrations/email';
import { createSlackConnector } from '@/integrations/slack';
import { resolveAdapterMode } from '@/integrations/modes';
import type { GithubConnector } from '@/integrations/github/types';
import type { EmailConnector } from '@/integrations/email/types';
import type { SlackConnector } from '@/integrations/slack/types';
import { AdapterNotImplementedError } from '@/integrations/errors';

export interface FlockLiveConnectors {
  delivery: { slack?: SlackConnector; email?: EmailConnector };
}

/**
 * The delivery connectors a signed-in edge uses against the live providers.
 * GitHub is not here: its installation id is a per-workspace credential, so
 * the workspace's connector is built on demand with
 * `githubConnectorForWorkspace` — a missing connection is a refusal on the
 * action, not a crash.
 */
export function flockLiveConnectors(): FlockLiveConnectors {
  const mode = resolveAdapterMode(getEnv());
  return {
    delivery: {
      slack: createSlackConnector(mode),
      email: createEmailConnector(mode),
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
 * The connectors the flock-landings cron uses (decision 0008). The cron
 * sweeps every workspace, and GitHub's installation id is a per-workspace
 * credential, so no single connector fits the sweep — the route builds one
 * per workspace with `githubConnectorForWorkspace`. Delivery connectors are
 * global (Slack webhook, email account), so they are built here once; an
 * unimplemented one is a skip, not an error. The route opens the handle
 * and passes it in: core receives the database, it never reaches for the
 * global `getDb()`.
 */
export interface FlockLandingsWiring {
  /** Builds the workspace's GitHub connector, or null when it has none. */
  githubConnectorForWorkspace(organizationId: string): Promise<GithubConnector | null>;
  delivery: { slack?: SlackConnector; email?: EmailConnector };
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
    delivery: { slack, email: createEmailConnector(mode) },
  };
}
