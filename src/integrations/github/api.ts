/**
 * The real GitHub connector (W-56): comment on issues and read pull requests
 * in the repos the workspace's GitHub App installation covers, nothing else.
 * Every call mints a short-lived installation token from the app's JWT (the
 * same flow the connect callback proved the install with); the token never
 * outlives the request. fetch is injected so tests run offline.
 */
import { fetchWithDeadline } from '../deadline';
import { GITHUB_API_BASE, githubApiHeaders } from './app-auth';
import { mintInstallationToken, type GithubInstallationToken } from './real';
import type {
  GithubConnector,
  GithubIssue,
  GithubPullRequest,
  IssueCommentResult,
  IssueLinkResult,
} from './types';

export interface GithubApiOptions {
  /** The workspace's GitHub App installation id, stored at connect time. */
  installationId: string;
  /** The GitHub App credentials; validated env supplies them in real modes. */
  appId: string;
  privateKey: string;
  /** Injectable transport; defaults to the global fetch. */
  fetchImpl?: typeof fetch;
}

const GITHUB_TIMEOUT_MS = 10_000;

/** `owner/repo` with each half encoded; the slash between them stays a slash. */
function repoPath(repo: string): string {
  return repo.split('/').map(encodeURIComponent).join('/');
}

/** `https://api.github.com/repos/{owner}/{repo}` → `owner/repo`. */
function repoOf(repositoryUrl: string | undefined): string {
  const parts = (repositoryUrl ?? '').split('/repos/')[1];
  return parts ?? '(unknown repo)';
}

/** One authenticated REST call, behind a deadline. */
async function githubCall<T>(
  options: GithubApiOptions,
  path: string,
  init: RequestInit = {},
): Promise<{ ok: true; data: T } | { ok: false; status: number; message: string }> {
  let token: GithubInstallationToken;
  try {
    token = await mintInstallationToken(options, {
      installationId: options.installationId,
      fetchImpl: options.fetchImpl,
    });
  } catch (error) {
    return {
      ok: false,
      status: 0,
      message: error instanceof Error ? error.message : 'GitHub refused the installation token.',
    };
  }
  const response = await fetchWithDeadline(
    options.fetchImpl ?? fetch,
    `${GITHUB_API_BASE}${path}`,
    {
      ...init,
      headers: {
        ...githubApiHeaders(token.token),
        ...init.headers,
      },
    },
    GITHUB_TIMEOUT_MS,
    () => new Error('The GitHub request did not settle.'),
  );
  const data = (await response.json().catch(() => undefined)) as
    (T & { message?: string }) | undefined;
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      message: data?.message ?? `GitHub returned HTTP ${response.status}.`,
    };
  }
  return { ok: true, data: data as T };
}

interface IssueResponse {
  number: number;
  title: string;
  state: string;
  html_url: string;
  pull_request?: { url: string };
}

interface PullRequestResponse {
  number: number;
  title: string;
  state: string;
  merged_at: string | null;
  html_url: string;
}

interface CommentResponse {
  id: number;
}

function toIssue(repo: string, data: IssueResponse): GithubIssue {
  return {
    repo,
    number: data.number,
    title: data.title,
    state: data.state === 'closed' ? 'closed' : 'open',
    url: data.html_url,
  };
}

export function createGithubApiConnector(options: GithubApiOptions): GithubConnector {
  async function getIssue(repo: string, issueNumber: number): Promise<IssueLinkResult> {
    const result = await githubCall<IssueResponse>(
      options,
      `/repos/${repoPath(repo)}/issues/${issueNumber}`,
    );
    if (!result.ok) return { ok: false, reason: result.message };
    // GitHub serves issues and pull requests from one endpoint; a PR payload
    // carries a `pull_request` key. The connector reads issues only — a PR
    // number is refused rather than silently treated as an issue.
    if (result.data.pull_request) {
      return { ok: false, reason: 'That number is a pull request, not an issue.' };
    }
    return { ok: true, issue: toIssue(repo, result.data) };
  }

  async function commentOnIssue(
    repo: string,
    issueNumber: number,
    body: string,
  ): Promise<IssueCommentResult> {
    const result = await githubCall<CommentResponse>(
      options,
      `/repos/${repoPath(repo)}/issues/${issueNumber}/comments`,
      { method: 'POST', body: JSON.stringify({ body }) },
    );
    if (!result.ok) return { ok: false, reason: result.message };
    return { ok: true, commentId: String(result.data.id) };
  }

  async function getPullRequest(repo: string, prNumber: number): Promise<GithubPullRequest | null> {
    const result = await githubCall<PullRequestResponse>(
      options,
      `/repos/${repoPath(repo)}/pulls/${prNumber}`,
    );
    if (!result.ok) return null;
    // GitHub's `state` stays "open" after a merge; `merged` is its own flag.
    const state = result.data.merged_at
      ? 'merged'
      : result.data.state === 'closed'
        ? 'closed'
        : 'open';
    return {
      repo,
      number: result.data.number,
      title: result.data.title,
      state,
      url: result.data.html_url,
    };
  }

  return { getIssue, commentOnIssue, getPullRequest };
}

interface IssueSearchItem {
  number?: number;
  title?: string;
  state?: string;
  html_url?: string;
  repository_url?: string;
}

interface IssueSearchResponse {
  items?: IssueSearchItem[];
}

/** One issue hit from the search endpoint, in the connector's shape. */
export interface GithubIssueHit {
  repo: string;
  number: number;
  title: string;
  state: 'open' | 'closed';
  url: string;
}

/**
 * The connector-lookup path's read (W-22): issue search across the
 * repositories the installation covers. A query in, issue hits out — the
 * same issues-only boundary `getIssue` keeps, and nothing here writes.
 * A refused search throws so the caller reports the fault; it never
 * returns a silent empty list for a transport failure.
 */
export async function searchInstallationIssues(
  options: GithubApiOptions,
  query: string,
): Promise<GithubIssueHit[]> {
  const result = await githubCall<IssueSearchResponse>(
    options,
    `/search/issues?q=${encodeURIComponent(`${query} is:issue`)}&per_page=3`,
  );
  if (!result.ok) {
    throw new Error(`GitHub refused the issue search: ${result.message}`);
  }
  return (result.data.items ?? []).map((item) => ({
    repo: repoOf(item.repository_url),
    number: item.number ?? 0,
    title: item.title ?? '',
    state: item.state === 'closed' ? ('closed' as const) : ('open' as const),
    url: item.html_url ?? '',
  }));
}
