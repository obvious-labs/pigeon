/**
 * The real GitHub connect plumbing (W-56): the connect flow sends the
 * workspace to the organization's installed GitHub App and proves the
 * install by minting a short-lived installation token from the app's JWT.
 * The mailbox adapter that will read issues and pull requests with that
 * token arrives with its connection package; until then the scripted
 * double answers real modes (decision 0008).
 */
import { fetchWithDeadline } from '../deadline';
import { appJwt, GITHUB_API_BASE, githubApiHeaders } from './app-auth';

export interface GithubAppConnectConfig {
  appId: string;
  privateKey: string;
}

const GITHUB_TIMEOUT_MS = 10_000;

/**
 * The install URL a Connect button sends the workspace admin to; GitHub
 * asks which repositories to grant there. `state` carries the workspace id
 * so the callback can attribute the grant.
 */
export function buildGithubInstallUrl(appSlug: string, state: string): string {
  return `https://github.com/apps/${appSlug}/installations/new?state=${encodeURIComponent(state)}`;
}

export interface GithubInstallationToken {
  token: string;
  expiresAt: string;
}

export interface GithubAppInstallation {
  id: number;
  account: { login: string } | null;
}

/**
 * The installations the App has, authenticated by the app JWT. Consumers
 * pick the installation that belongs to them; minting a token for one is
 * `mintInstallationToken`.
 */
export async function listAppInstallations(
  config: GithubAppConnectConfig,
  options: { fetchImpl?: typeof fetch } = {},
): Promise<GithubAppInstallation[]> {
  const response = await fetchWithDeadline(
    options.fetchImpl ?? fetch,
    `${GITHUB_API_BASE}/app/installations`,
    { headers: githubApiHeaders(appJwt(config.appId, config.privateKey)) },
    GITHUB_TIMEOUT_MS,
    () => new Error('The GitHub installations request did not settle.'),
  );
  if (!response.ok) {
    throw new Error(`GitHub refused the installation list (HTTP ${response.status}).`);
  }
  const data = (await response.json().catch(() => undefined)) as
    GithubAppInstallation[] | undefined;
  if (!Array.isArray(data)) {
    throw new Error('GitHub returned no installations.');
  }
  return data;
}

/** Mints a short-lived installation token from the app's JWT. */
export async function mintInstallationToken(
  config: GithubAppConnectConfig,
  options: { installationId: string; fetchImpl?: typeof fetch },
): Promise<GithubInstallationToken> {
  const response = await fetchWithDeadline(
    options.fetchImpl ?? fetch,
    `${GITHUB_API_BASE}/app/installations/${encodeURIComponent(options.installationId)}/access_tokens`,
    {
      method: 'POST',
      headers: githubApiHeaders(appJwt(config.appId, config.privateKey)),
    },
    GITHUB_TIMEOUT_MS,
    () => new Error('The GitHub token request did not settle.'),
  );
  if (!response.ok) {
    throw new Error(`GitHub refused the installation token (HTTP ${response.status}).`);
  }
  const data = (await response.json()) as { token?: string; expires_at?: string };
  if (!data.token || !data.expires_at) {
    throw new Error('GitHub returned no installation token.');
  }
  return { token: data.token, expiresAt: data.expires_at };
}
