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
import { completeGithubConnect } from '@/core/connectors/connect';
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
  if (!installationId) {
    logConnectFailure('missing_installation_id', 'GitHub returned no installation_id.', '');
    return redirectToConnectors(request, 'github-failed', 'missing_installation_id');
  }
  const result = await completeGithubConnect(db, env, {
    organizationId,
    installationId,
    connectedById: userId,
    state: request.nextUrl.searchParams.get('state') ?? undefined,
    code: request.nextUrl.searchParams.get('code') ?? undefined,
  });
  if (!result.ok) {
    logConnectFailure(result.code ?? 'unexpected', result.reason, installationId);
    return redirectToConnectors(request, 'github-failed', result.code ?? 'unexpected');
  }
  return redirectToConnectors(request, 'github-connected');
}
