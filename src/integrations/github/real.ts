/**
 * The real GitHub adapter (W-56): the connect flow sends the workspace to the
 * organization's installed GitHub App; the adapter mints an installation
 * token from the app's JWT and comments on issues and reads pull requests
 * with it, nothing else (K-6). fetch is injected so tests run offline.
 */
import { appJwt } from '../feedback-delivery/github';
import { fetchWithDeadline } from '../deadline';
import type { GithubConnector, GithubIssue, GithubPullRequest } from './types';

export interface GithubAppConnectConfig {
  appId: string;
  privateKey: string;
}

export interface GithubRealOptions {
  appId: string;
  privateKey: string;
  /** The installation the workspace chose when installing the app. */
  installationId: string;
  fetchImpl?: typeof fetch;
}

const GITHUB_API_BASE = 'https://api.github.com';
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
      headers: {
        Authorization: `Bearer ${appJwt(config.appId, config.privateKey)}`,
        Accept: 'application/vnd.github+json',
      },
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

interface GithubIssueResponse {
  number?: number;
  title?: string;
  state?: string;
  html_url?: string;
  message?: string;
}

interface GithubPullResponse {
  number?: number;
  title?: string;
  state?: string;
  merged_at?: string | null;
  html_url?: string;
}

export function createGithubRealConnector(options: GithubRealOptions): GithubConnector {
  const doFetch = options.fetchImpl ?? fetch;
  let cachedToken: GithubInstallationToken | null = null;

  async function installationToken(): Promise<string> {
    if (cachedToken && new Date(cachedToken.expiresAt).getTime() > Date.now() + 60_000) {
      return cachedToken.token;
    }
    const minted = await mintInstallationToken(
      { appId: options.appId, privateKey: options.privateKey },
      { installationId: options.installationId, fetchImpl: doFetch },
    );
    cachedToken = minted;
    return minted.token;
  }

  async function githubFetch<T>(path: string, init?: RequestInit): Promise<{ status: number; data: T }> {
    const token = await installationToken();
    const response = await fetchWithDeadline(
      doFetch,
      `${GITHUB_API_BASE}${path}`,
      {
        ...init,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          ...init?.headers,
        },
      },
      GITHUB_TIMEOUT_MS,
      () => new Error('The GitHub request did not settle.'),
    );
    return { status: response.status, data: (await response.json()) as T };
  }

  return {
    async getIssue(repo, issueNumber): Promise<{ ok: true; issue: GithubIssue } | { ok: false; reason: string }> {
      const { status, data } = await githubFetch<GithubIssueResponse>(
        `/repos/${repo}/issues/${issueNumber}`,
      );
      if (status !== 200 || !data.number || !data.title) {
        return { ok: false, reason: `GitHub has no issue ${issueNumber} in ${repo}.` };
      }
      return {
        ok: true,
        issue: {
          repo,
          number: data.number,
          title: data.title,
          state: data.state === 'closed' ? 'closed' : 'open',
          url: data.html_url ?? '',
        },
      };
    },

    async commentOnIssue(repo, issueNumber, body): Promise<{ ok: true; commentId: string } | { ok: false; reason: string }> {
      const { status, data } = await githubFetch<{ id?: number; message?: string }>(
        `/repos/${repo}/issues/${issueNumber}/comments`,
        { method: 'POST', body: JSON.stringify({ body }) },
      );
      if (status !== 201 || !data.id) {
        return { ok: false, reason: `GitHub would not take the comment (HTTP ${status}).` };
      }
      return { ok: true, commentId: String(data.id) };
    },

    async getPullRequest(repo, prNumber): Promise<GithubPullRequest | null> {
      const { status, data } = await githubFetch<GithubPullResponse>(`/repos/${repo}/pulls/${prNumber}`);
      if (status !== 200 || !data.number || !data.title) return null;
      return {
        repo,
        number: data.number,
        title: data.title,
        state: data.merged_at ? 'merged' : data.state === 'closed' ? 'closed' : 'open',
        url: data.html_url ?? '',
      };
    },
  };
}
