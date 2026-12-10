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
import type { GithubConnector, GithubPullRequest } from '@/integrations/github/types';
import type { SlackConnector } from '@/integrations/slack/types';
import type { GmailConnector } from '@/integrations/gmail/types';
import { AdapterNotImplementedError } from '@/integrations/errors';
import { AdapterFaultError } from '@/integrations/faults';
import { readConnectorAccessToken } from '../connectors/credentials';
import { CredentialDecryptionError } from '../connectors/crypto';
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
 * `gmailConnectorForWorkspace`. Slack's bot token is a per-workspace row
 * too (D-1): read here per call, so a workspace without Slack connected
 * gets no Slack connector instead of a thrown factory — the missing
 * connection becomes the named partial case on the send path, never a 500.
 */
export async function flockLiveConnectors(
  db: AnyDb,
  organizationId: string,
): Promise<FlockLiveConnectors> {
  const mode = resolveAdapterMode(getEnv());
  if (mode === 'emulated') {
    // The scripted double needs no token, and a test workspace may have
    // no Slack row at all — the double is the connector either way.
    return { delivery: { slack: createSlackConnector(mode) } };
  }
  const botToken = await readConnectorAccessToken(db, { organizationId, kind: 'slack' });
  if (!botToken) {
    return { delivery: { slack: undefined } };
  }
  return { delivery: { slack: createSlackConnector(mode, undefined, { botToken }) } };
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
  const installationId = await readConnectorAccessToken(db, { organizationId, kind: 'github' });
  if (!installationId) return null;
  return createGithubConnector(mode, undefined, {
    installationId,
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
  const accessToken = await ensureFreshGmailToken(db, organizationId);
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

/**
 * The live pull request on the linked issue (W-56b): read through the
 * workspace's GitHub connector at request time. A workspace with no
 * connector, a failed read, or no pull request on the issue reads null —
 * the card renders no PR line rather than a fabricated state. This is a
 * page read, not a landing signal; the landing trigger asks the same
 * question inside `checkFlockLandings` (D-2).
 */
export async function flockPullRequest(
  db: AnyDb,
  env: Pick<Env, 'appEnv' | 'githubAppId' | 'githubPrivateKey'>,
  organizationId: string,
  issue: { repo: string; issueNumber: number },
): Promise<GithubPullRequest | null> {
  let github: GithubConnector | null;
  try {
    github = await githubConnectorForWorkspace(db, env, organizationId);
  } catch (error) {
    if (error instanceof CredentialDecryptionError) {
      console.error('flock pull request: credential decryption failed', {
        organizationId: error.organizationId,
        kind: error.kind,
        reason: error.reason,
      });
      return null;
    }
    throw error;
  }
  if (!github) return null;
  try {
    return await github.findPullRequestForIssue(issue.repo, issue.issueNumber);
  } catch (error) {
    // A faulted read degrades the card to no PR line; it never fails the
    // page. Unknown errors are still bugs.
    if (!(error instanceof AdapterFaultError)) throw error;
    return null;
  }
}
