/**
 * The GitHub connector (decision 0008): comment on issues and read pull
 * requests in linked repos, nothing else (W-56, K-6).
 */

export interface GithubIssue {
  repo: string;
  number: number;
  title: string;
  state: 'open' | 'closed';
  url: string;
}

export interface GithubPullRequest {
  repo: string;
  number: number;
  title: string;
  state: 'open' | 'merged' | 'closed';
  url: string;
}

export type IssueLinkResult = { ok: true; issue: GithubIssue } | { ok: false; reason: string };

export type IssueCommentResult = { ok: true; commentId: string } | { ok: false; reason: string };

export interface GithubConnector {
  getIssue(repo: string, issueNumber: number): Promise<IssueLinkResult>;
  commentOnIssue(repo: string, issueNumber: number, body: string): Promise<IssueCommentResult>;
  getPullRequest(repo: string, prNumber: number): Promise<GithubPullRequest | null>;
  /**
   * The pull request GitHub associates with an issue — the fix PR, the
   * same one GitHub's own "Developed in" panel names — or null when
   * GitHub knows of none or the read fails (the same silent-null as
   * `getPullRequest`: a missing read degrades, it never fabricates).
   */
  findPullRequestForIssue(repo: string, issueNumber: number): Promise<GithubPullRequest | null>;
}
