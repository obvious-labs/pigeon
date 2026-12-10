import type {
  GithubConnector,
  GithubIssue,
  GithubPullRequest,
  IssueCommentResult,
  IssueLinkResult,
} from '@/integrations/github/types';
import { createFaultGate, type FaultSwitches } from './fault-gate';

/**
 * The GitHub double: scripted issues and pull requests for linked repos
 * only. Commenting is the only write; an unknown issue number is refused
 * with the K-6 copy.
 */

export interface IssueComment {
  repo: string;
  issueNumber: number;
  body: string;
  commentedAt: string;
}

export type PullRequestFixture = GithubPullRequest & {
  /** The linked issue the PR fixes, when the fixture models one. */
  forIssueNumber?: number;
};

export interface GithubRepoFixture {
  repo: string;
  issues?: GithubIssue[];
  pullRequests?: PullRequestFixture[];
}

export interface GithubDoubleConfig {
  repos?: GithubRepoFixture[];
}

export interface GithubDouble extends GithubConnector {
  readonly switches: FaultSwitches;
  /** Comments the double accepted, oldest first. */
  readonly comments: readonly IssueComment[];
}

const UNKNOWN_ISSUE_COPY = 'No issue has that number. Check it in GitHub, like #212.';

function defaultRepos(): GithubRepoFixture[] {
  return [
    {
      repo: 'birdseed/app',
      issues: [
        {
          repo: 'birdseed/app',
          number: 212,
          title: 'Dark mode, please',
          state: 'open',
          url: 'https://github.com/birdseed/app/issues/212',
        },
      ],
      pullRequests: [
        {
          repo: 'birdseed/app',
          number: 219,
          title: 'Add the dark theme toggle',
          state: 'open',
          url: 'https://github.com/birdseed/app/pull/219',
          forIssueNumber: 212,
        },
      ],
    },
  ];
}

export function createGithubDouble(config: GithubDoubleConfig = {}): GithubDouble {
  const repos: GithubRepoFixture[] = config.repos ?? defaultRepos();
  const comments: IssueComment[] = [];
  const { gate, switches } = createFaultGate('GitHub');

  const findIssue = (repo: string, issueNumber: number): GithubIssue | undefined =>
    repos
      .filter((r) => r.repo === repo)
      .flatMap((r) => r.issues ?? [])
      .find((issue) => issue.number === issueNumber);

  return {
    switches,
    comments,

    async getIssue(repo: string, issueNumber: number): Promise<IssueLinkResult> {
      await gate();
      const issue = findIssue(repo, issueNumber);
      if (!issue) return { ok: false, reason: UNKNOWN_ISSUE_COPY };
      return { ok: true, issue: { ...issue } };
    },

    async commentOnIssue(
      repo: string,
      issueNumber: number,
      body: string,
    ): Promise<IssueCommentResult> {
      await gate();
      const issue = findIssue(repo, issueNumber);
      if (!issue) return { ok: false, reason: UNKNOWN_ISSUE_COPY };
      const commentedAt = new Date().toISOString();
      const commentId = `comment_${comments.length + 1}`;
      comments.push({ repo, issueNumber, body, commentedAt });
      return { ok: true, commentId };
    },

    async getPullRequest(repo: string, prNumber: number): Promise<GithubPullRequest | null> {
      await gate();
      const pullRequest = repos
        .filter((r) => r.repo === repo)
        .flatMap((r) => r.pullRequests ?? [])
        .find((pr) => pr.number === prNumber);
      return pullRequest ? { ...pullRequest } : null;
    },

    async findPullRequestForIssue(
      repo: string,
      issueNumber: number,
    ): Promise<GithubPullRequest | null> {
      await gate();
      const pullRequest = repos
        .filter((r) => r.repo === repo)
        .flatMap((r) => r.pullRequests ?? [])
        .find((pr) => pr.forIssueNumber === issueNumber);
      return pullRequest ? { ...pullRequest } : null;
    },
  };
}
