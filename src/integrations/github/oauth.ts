/**
 * The GitHub connect flow's user-authorization proof (red team audit finding
 * 3, 2026-12-09): with the app's "Request user authorization (OAuth) during
 * installation" setting on, the install trip returns a user code the
 * signed-in person just consented with. Exchanging it and listing
 * GET /user/installations proves the user can access the installation —
 * minting an installation token alone proves only that the installation
 * belongs to Pigeon's app, which is true of every customer's. fetch is
 * injected so tests run offline.
 */
import { fetchWithDeadline } from '../deadline';

export interface GithubUserAuthConfig {
  clientId: string;
  clientSecret: string;
}

const GITHUB_API_BASE = 'https://api.github.com';
// The OAuth code exchange lives on github.com, not the API host: the
// api.github.com/applications/{client_id}/token route checks or resets an
// existing token, so posting a user code there only yields 422
// "code is not a permitted key" (red team audit follow-up, 2026-12-09).
const GITHUB_OAUTH_TOKEN_URL = 'https://github.com/login/oauth/access_token';
const GITHUB_TIMEOUT_MS = 10_000;

/** Exchanges the user authorization code for the user's access token. */
export async function exchangeGithubUserCode(
  config: GithubUserAuthConfig,
  request: { code: string; fetchImpl?: typeof fetch },
): Promise<{ userToken: string }> {
  const response = await fetchWithDeadline(
    request.fetchImpl ?? fetch,
    GITHUB_OAUTH_TOKEN_URL,
    {
      method: 'POST',
      headers: {
        // The web-application-flow exchange takes the client credentials in
        // the body; HTTP Basic auth is only for the api.github.com
        // check/reset-token route.
        accept: 'application/json',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        code: request.code,
      }),
    },
    GITHUB_TIMEOUT_MS,
    () => new Error('The GitHub user-authorization exchange did not settle.'),
  );
  const data = (await response.json().catch(() => undefined)) as
    { access_token?: string; error?: string; error_description?: string } | undefined;
  if (!response.ok || !data?.access_token) {
    throw new Error(
      data?.error_description || data?.error
        ? `GitHub refused the user authorization: ${data?.error_description ?? data?.error}`
        : 'GitHub refused the user authorization.',
    );
  }
  return { userToken: data.access_token };
}

interface InstallationsResponse {
  installations?: Array<{ id: number }>;
}

/**
 * The real gate: true only when GitHub lists the installation among the ones
 * the user's own account may access. A user token from the exchanged code
 * speaks for the user; the app JWT or an installation token cannot answer it.
 */
export async function userCanAccessGithubInstallation(request: {
  userToken: string;
  installationId: string;
  fetchImpl?: typeof fetch;
}): Promise<boolean> {
  const response = await fetchWithDeadline(
    request.fetchImpl ?? fetch,
    `${GITHUB_API_BASE}/user/installations`,
    {
      headers: {
        authorization: `Bearer ${request.userToken}`,
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
      },
    },
    GITHUB_TIMEOUT_MS,
    () => new Error('The GitHub installation check did not settle.'),
  );
  if (!response.ok) {
    throw new Error(`GitHub refused the installation check (HTTP ${response.status}).`);
  }
  const data = (await response.json().catch(() => undefined)) as InstallationsResponse | undefined;
  const ids = data?.installations?.map((installation) => String(installation.id)) ?? [];
  return ids.includes(request.installationId);
}
