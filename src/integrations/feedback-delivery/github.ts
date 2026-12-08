import { createSign } from 'node:crypto';

import { FEEDBACK_ISSUE_REPO, feedbackIssueBody } from './message';
import type { FeedbackDeliveryNote, FeedbackIssueResult } from './types';

/**
 * The real GitHub half of the feedback delivery: one issue per note on
 * obvious-labs/pigeon, authenticated as the workspace's GitHub App
 * (woc_feedbackDeliv1). No SDK — the App token flow is two calls, and the
 * transport is injectable so tests run offline.
 *
 * Guard against duplicates (change order: "a failed delivery never retries
 * into a duplicate issue without a guard"): the issue body carries the
 * note's id as a marker, and an existing issue with that marker is returned
 * instead of a second create. The claim in the database is the first guard;
 * this is the second, for a delivery retried after the claim was lost.
 */

const API_ROOT = 'https://api.github.com';

export interface GithubIssueCreatorOptions {
  /** The GitHub App id (the JWT issuer). */
  appId?: string;
  /** The App's PEM private key, possibly with escaped newlines. */
  privateKey?: string;
  /** Injectable transport; defaults to the global fetch. */
  fetchImpl?: typeof fetch;
}

interface InstallationTokenResponse {
  token: string;
}

interface IssueResponse {
  number: number;
  html_url: string;
}

interface SearchResponse {
  total_count: number;
  items: Array<{ html_url: string }>;
}

/** RS256 JSON Web Token for the GitHub App, good for ten minutes. */
export function appJwt(appId: string, privateKey: string, now: number = Date.now()): string {
  const header = { alg: 'RS256', typ: 'JWT' };
  const payload = {
    iat: Math.floor(now / 1000) - 60,
    exp: Math.floor(now / 1000) + 540,
    iss: appId,
  };
  const encode = (value: object): string =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  const input = `${encode(header)}.${encode(payload)}`;
  const signer = createSign('RSA-SHA256');
  signer.update(input);
  // Secret stores commonly hand the PEM through with escaped newlines.
  const pem = privateKey.replace(/\\n/g, '\n');
  return `${input}.${signer.sign(pem).toString('base64url')}`;
}

async function getJson<T>(
  fetchImpl: typeof fetch,
  url: string,
  token: string,
): Promise<{ status: number; data: T | undefined }> {
  const response = await fetchImpl(url, {
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
    },
  });
  const data = (await response.json().catch(() => undefined)) as T | undefined;
  return { status: response.status, data };
}

export function createGithubFeedbackIssueCreator(
  options: GithubIssueCreatorOptions = {},
): (note: FeedbackDeliveryNote) => Promise<FeedbackIssueResult> {
  const { appId, privateKey, fetchImpl = fetch } = options;

  return async (note: FeedbackDeliveryNote): Promise<FeedbackIssueResult> => {
    if (appId === undefined || appId === '' || privateKey === undefined || privateKey === '') {
      // No App credentials in this environment: the issue is skipped, not failed.
      console.log(
        '[feedback-delivery] GITHUB_APP_ID or GITHUB_PRIVATE_KEY is unset; the GitHub issue was skipped.',
      );
      return { ok: false, reason: 'GitHub App credentials are not configured.', skipped: true };
    }

    let token: string;
    try {
      const jwt = appJwt(appId, privateKey);
      const installations = await getJson<Array<{ id: number; account: { login: string } | null }>>(
        fetchImpl,
        `${API_ROOT}/app/installations`,
        jwt,
      );
      const installation =
        installations.data?.find((entry) => entry.account?.login === 'obvious-labs') ??
        installations.data?.[0];
      if (!installation) {
        return { ok: false, reason: 'The GitHub App has no installation to mint a token from.' };
      }
      const tokenResponse = await fetchImpl(
        `${API_ROOT}/app/installations/${installation.id}/access_tokens`,
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${jwt}`,
            accept: 'application/vnd.github+json',
          },
        },
      );
      const tokenData = (await tokenResponse.json().catch(() => undefined)) as
        InstallationTokenResponse | undefined;
      if (!tokenResponse.ok || tokenData?.token === undefined) {
        return {
          ok: false,
          reason: `Minting the App installation token failed with ${tokenResponse.status}.`,
        };
      }
      token = tokenData.token;
    } catch (error) {
      return { ok: false, reason: `The GitHub App authentication failed: ${String(error)}` };
    }

    try {
      // The second duplicate guard: an issue already carrying this note's
      // marker is returned, never created twice.
      const marker = `feedback-note:${note.noteId}`;
      const search = await getJson<SearchResponse>(
        fetchImpl,
        `${API_ROOT}/search/issues?q=${encodeURIComponent(`repo:${FEEDBACK_ISSUE_REPO} "${marker}" in:body`)}`,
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
        `${API_ROOT}/repos/${FEEDBACK_ISSUE_REPO}/labels/feedback`,
        token,
      );
      const labels = label.status === 200 ? ['feedback'] : undefined;

      const response = await fetchImpl(`${API_ROOT}/repos/${FEEDBACK_ISSUE_REPO}/issues`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          accept: 'application/vnd.github+json',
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
