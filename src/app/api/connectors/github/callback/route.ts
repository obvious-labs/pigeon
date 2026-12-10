/**
 * GET /api/connectors/github/callback — the installed GitHub App returns here
 * after the install trip (W-56). A thin edge: the session identifies the
 * workspace, the connectors domain verifies the signed state, proves the
 * user can access the installation (a user-authorization code plus
 * GET /user/installations — the install-token mint alone proves nothing
 * about the requester), records the connection, and the browser lands back
 * on the Connectors page.
 *
 * Every failure logs one structured line (`github_connect_failed`, with a
 * stable reason code) and redirects with `&reason=<code>` appended, so a
 * production run names its failing step in both the runtime logs and the
 * callback URL — run 4 (2026-12-09) could not, and the flow's failure was
 * indistinguishable from the outside. Codes and reasons are non-secret:
 * no token, code, state or key value is ever logged.
 */
import { NextResponse, type NextRequest } from 'next/server';

import { requireWorkspaceContext } from '@/auth/workspace';
import {
  completeGithubConnect,
  completeGithubConnectUpdate,
  completeGithubExistingConnect,
} from '@/core/connectors/connect';
import { getEnv } from '@/env';

/** The structured failure line — one event, one reason code, no secrets. */
function logConnectFailure(code: string, reason: string, installationId: string): void {
  console.error(JSON.stringify({ event: 'github_connect_failed', code, reason, installationId }));
}

/** The Connectors-page redirect; the reason code rides along for the run log. */
function redirectToConnectors(request: NextRequest, flag: string, reason?: string): NextResponse {
  const url = new URL('/connectors', request.nextUrl.origin);
  url.searchParams.set('connect', flag);
  if (reason) url.searchParams.set('reason', reason);
  return NextResponse.redirect(url);
}

export async function GET(request: NextRequest) {
  const { db, organizationId, userId } = await requireWorkspaceContext();
  const env = getEnv();
  const installationId = request.nextUrl.searchParams.get('installation_id');
  const state = request.nextUrl.searchParams.get('state') ?? undefined;
  const code = request.nextUrl.searchParams.get('code') ?? undefined;

  // GH-2 (todo_ziCJWgKI, Dec 10): the return shapes the already-installed
  // case can produce, each with its own proof:
  // - installation_id + state + code: the install trip (W-56, unchanged).
  // - installation_id + code, no state: the update-shaped authorization
  //   return — GitHub re-prompts the authorization on an access change; the
  //   session names the workspace, the code is the proof.
  // - state + code, no installation_id: the "Use an existing installation"
  //   user-authorization trip; the callback picks the installation from
  //   GET /user/installations.
  // - an installation_id with no code: nothing verifiable — GitHub came
  //   back from the app's settings (setup_action=update) without the
  //   authorization proof, so the honest refusal is unverified_return.
  if (!installationId) {
    if (state && code) {
      const result = await completeGithubExistingConnect(db, env, {
        organizationId,
        connectedById: userId,
        state,
        code,
      });
      if (!result.ok) {
        logConnectFailure(result.code ?? 'unexpected', result.reason, '');
        return redirectToConnectors(request, 'github-failed', result.code ?? 'unexpected');
      }
      return redirectToConnectors(request, 'github-connected');
    }
    logConnectFailure('missing_installation_id', 'GitHub returned no installation_id.', '');
    return redirectToConnectors(request, 'github-failed', 'missing_installation_id');
  }
  if (!code) {
    logConnectFailure(
      'unverified_return',
      'GitHub returned without the user-authorization code',
      installationId,
    );
    return redirectToConnectors(request, 'github-failed', 'unverified_return');
  }
  const result = state
    ? await completeGithubConnect(db, env, {
        organizationId,
        installationId,
        connectedById: userId,
        state,
        code,
      })
    : await completeGithubConnectUpdate(db, env, {
        organizationId,
        installationId,
        connectedById: userId,
        code,
      });
  if (!result.ok) {
    logConnectFailure(result.code ?? 'unexpected', result.reason, installationId);
    return redirectToConnectors(request, 'github-failed', result.code ?? 'unexpected');
  }
  return redirectToConnectors(request, 'github-connected');
}
