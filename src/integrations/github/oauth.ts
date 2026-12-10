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

/**
 * The plain user-authorization trip (GH-2, todo_ziCJWgKI): the way in when
 * the organization already has the app installed — GitHub's install page
 * offers a stateless Configure link there, so the install trip can never
 * complete. This is the web-application-flow authorize URL the app's
 * callback URL receives code + state from; it needs no app-settings change
 * beyond the callback URL the install flow already requires.
 */
export function buildGithubUserAuthUrl(
  clientId: string,
  redirectUri: string,
  state: string,
): string {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    state,
  });
  return `https://github.com/login/oauth/authorize?${params.toString()}`;
}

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
  installations?: Array<{ id: number; account?: { login?: string } }>;
}

/** One installation GET /user/installations lists for the user. */
export interface GithubUserInstallation {
  id: number;
  /** The installation's account login; GH-1 records it on the connector row. */
  accountLogin: string | null;
}

/**
 * The installations of this app the user's own account may access (a user
 * token from the exchanged code speaks for the user; the app JWT or an
 * installation token cannot answer it). For a GitHub App user token this
 * endpoint lists only that app's installations. HTTP errors throw; the
 * callers shape their own failure codes.
 */
export async function listUserInstallations(request: {
  userToken: string;
  fetchImpl?: typeof fetch;
}): Promise<GithubUserInstallation[]> {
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
  return (data?.installations ?? []).map((installation) => ({
    id: installation.id,
    accountLogin: installation.account?.login ?? null,
  }));
}

/**
 * How hard to believe a "not listed" answer. A brand-new installation can
 * take a few seconds to appear in GET /user/installations for the user who
 * just created it (the run-4 production signature: the exchange succeeded,
 * then the check ran ~1s after the install and saw nothing, while the same
 * installation listed fine minutes later) — so a false verdict is retried
 * briefly before the connect is failed for good. HTTP errors are not
 * retried: they surface immediately with their reason code.
 */
const INSTALLATION_CHECK_ATTEMPTS = 3;
const INSTALLATION_CHECK_RETRY_DELAY_MS = 750;

/**
 * The real gate, plus the account the connection belongs to (GH-1,
 * todo_OYwI6hF9): true only when GitHub lists the installation among the
 * ones the user's own account may access, with the installation's account
 * login so the connector row records the REAL account — never the demo
 * draw's birdseed/app label. A user token from the exchanged code speaks
 * for the user; the app JWT or an installation token cannot answer it.
 */
export async function accessibleGithubInstallation(request: {
  userToken: string;
  installationId: string;
  fetchImpl?: typeof fetch;
  /** Test seam: pin the retry count and pacing; defaults are production's. */
  attempts?: number;
  retryDelayMs?: number;
}): Promise<{ accessible: true; accountLogin: string | null } | { accessible: false }> {
  const attempts = request.attempts ?? INSTALLATION_CHECK_ATTEMPTS;
  const retryDelayMs = request.retryDelayMs ?? INSTALLATION_CHECK_RETRY_DELAY_MS;
  const installations = await listUserInstallations({
    userToken: request.userToken,
    fetchImpl: request.fetchImpl,
  });
  const installation = installations.find(
    (candidate) => String(candidate.id) === request.installationId,
  );
  if (installation) {
    return { accessible: true, accountLogin: installation.accountLogin };
  }
  // Not listed: the fresh-installation race is still live — look again
  // before concluding the user is not authorized.
  if (attempts > 1) {
    await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    return accessibleGithubInstallation({
      ...request,
      attempts: attempts - 1,
    });
  }
  return { accessible: false };
}
