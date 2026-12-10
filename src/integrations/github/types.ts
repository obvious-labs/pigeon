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

export type IssueLinkResult =
  | { ok: true; issue: GithubIssue }
  | {
      ok: false;
      reason: string;
      /** GitHub's HTTP status for the failed read, when the adapter saw one.
       * The emulated double never sets it; callers must not branch on its
       * absence. */
      status?: number;
      /**
       * True only when GitHub answered 404 for the repository itself (the
       * adapter probed `/repos/{owner}/{repo}` with the real response —
       * never inferred from the issue lookup alone, which 404s for both a
       * missing repo and a missing number). GH-1, todo_OYwI6hF9.
       */
      repoUnreachable?: boolean;
    };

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
