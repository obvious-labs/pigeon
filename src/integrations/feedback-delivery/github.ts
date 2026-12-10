import { GITHUB_API_BASE, githubApiHeaders } from '../github/app-auth';
import { listAppInstallations, mintInstallationToken } from '../github/real';
import { feedbackIssueBody } from './message';
import type { FeedbackDeliveryNote, FeedbackIssueResult } from './types';

/**
 * The real GitHub half of the feedback delivery: one issue per note on the
 * repo FEEDBACK_ISSUE_REPO names, authenticated as the workspace's GitHub App
 * (woc_feedbackDeliv1). No SDK — the App token flow is two calls, both of
 * them `integrations/github`'s (the installation list and the token mint,
 * each behind a deadline), and the transport is injectable so tests run
 * offline.
 *
 * Guard against duplicates (change order: "a failed delivery never retries
 * into a duplicate issue without a guard"): the issue body carries the
 * note's id as a marker, and an existing issue with that marker is returned
 * instead of a second create. The claim in the database is the first guard;
 * this is the second, for a delivery retried after the claim was lost.
 */

export interface GithubIssueCreatorOptions {
  /** The GitHub App id (the JWT issuer). */
  appId?: string;
  /** The App's PEM private key, possibly with escaped newlines. */
  privateKey?: string;
  /** The `owner/repo` the issues land on (FEEDBACK_ISSUE_REPO). Unset, the
   * issue is skipped — the destination is never guessed (todo_UrUPmVH0). */
  repo?: string;
  /** Injectable transport; defaults to the global fetch. */
  fetchImpl?: typeof fetch;
}

interface IssueResponse {
  number: number;
  html_url: string;
}

interface SearchResponse {
  total_count: number;
  items: Array<{ html_url: string }>;
}

async function getJson<T>(
  fetchImpl: typeof fetch,
  url: string,
  token: string,
): Promise<{ status: number; data: T | undefined }> {
  const response = await fetchImpl(url, { headers: githubApiHeaders(token) });
  const data = (await response.json().catch(() => undefined)) as T | undefined;
  return { status: response.status, data };
}

export function createGithubFeedbackIssueCreator(
  options: GithubIssueCreatorOptions = {},
): (note: FeedbackDeliveryNote) => Promise<FeedbackIssueResult> {
  const { appId, privateKey, fetchImpl = fetch } = options;
  const repo = options.repo;

  return async (note: FeedbackDeliveryNote): Promise<FeedbackIssueResult> => {
    if (repo === undefined || repo === '') {
      // No destination repo in this environment: the issue is skipped, not
      // failed. Delivery is off until FEEDBACK_ISSUE_REPO names a repo —
      // public code must never guess where user feedback lands.
      console.log(
        '[feedback-delivery] FEEDBACK_ISSUE_REPO is unset; the GitHub issue was skipped.',
      );
      return { ok: false, reason: 'The feedback issue repo is not configured.', skipped: true };
    }
    const repoOwner = repo.split('/', 1)[0];
    if (appId === undefined || appId === '' || privateKey === undefined || privateKey === '') {
      // No App credentials in this environment: the issue is skipped, not failed.
      console.log(
        '[feedback-delivery] GITHUB_APP_ID or GITHUB_PRIVATE_KEY is unset; the GitHub issue was skipped.',
      );
      return { ok: false, reason: 'GitHub App credentials are not configured.', skipped: true };
    }

    let token: string;
    try {
      const config = { appId, privateKey };
      const installations = await listAppInstallations(config, { fetchImpl });
      const installation =
        installations.find((entry) => entry.account?.login === repoOwner) ?? installations[0];
      if (!installation) {
        return { ok: false, reason: 'The GitHub App has no installation to mint a token from.' };
      }
      token = (
        await mintInstallationToken(config, {
          installationId: String(installation.id),
          fetchImpl,
        })
      ).token;
    } catch (error) {
      return { ok: false, reason: `The GitHub App authentication failed: ${String(error)}` };
    }

    try {
      // The second duplicate guard: an issue already carrying this note's
      // marker is returned, never created twice.
      const marker = `feedback-note:${note.noteId}`;
      const search = await getJson<SearchResponse>(
        fetchImpl,
        `${GITHUB_API_BASE}/search/issues?q=${encodeURIComponent(`repo:${repo} "${marker}" in:body`)}`,
        token,
      );
      if (search.status === 200 && (search.data?.total_count ?? 0) > 0) {
        const existing = search.data?.items[0];
        if (existing) {
          return { ok: true, issueUrl: existing.html_url };
        }
      }

      // The 'feedback' label goes on only when the repo has one.
      const label = await getJson<unknown>(
        fetchImpl,
        `${GITHUB_API_BASE}/repos/${repo}/labels/feedback`,
        token,
      );
      const labels = label.status === 200 ? ['feedback'] : undefined;

      const response = await fetchImpl(`${GITHUB_API_BASE}/repos/${repo}/issues`, {
        method: 'POST',
        headers: {
          ...githubApiHeaders(token),
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          title: note.title,
          body: feedbackIssueBody(note),
          ...(labels ? { labels } : {}),
        }),
      });
      const issue = (await response.json().catch(() => undefined)) as IssueResponse | undefined;
      if (!response.ok || issue === undefined) {
        return { ok: false, reason: `Creating the GitHub issue failed with ${response.status}.` };
      }
      return { ok: true, issueUrl: issue.html_url };
    } catch (error) {
      return { ok: false, reason: `Creating the GitHub issue failed: ${String(error)}` };
    }
  };
}
