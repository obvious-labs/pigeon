/**
 * GET /api/connectors/slack/callback — Slack returns here after the OAuth
 * install trip (W-53). A thin edge: the session identifies the workspace,
 * the connectors domain verifies the signed state and exchanges the code,
 * and the browser lands back on the Connectors page with a one-word result
 * flag.
 *
 * Every failure logs one structured line (`slack_connect_failed`, with a
 * stable reason code) and redirects with `&reason=<code>` appended, so a
 * production run names its failing step in both the runtime logs and the
 * callback URL — the GitHub flow's run-4 lesson, applied here (Dec 10's
 * production bounce was indistinguishable from the outside). Slack's own
 * decline (error=access_denied on the return trip) is a decision, not a
 * fault: it lands with the declined words instead of a generic retry. A
 * sign-in that did not survive the trip returns the person to /sign-in
 * carrying `next` back to the Connectors page, so re-signing in continues
 * the flow instead of stranding them in the inbox. Codes and reasons are
 * non-secret: no token, code, state or key value is ever logged.
 */
import { NextResponse, type NextRequest } from 'next/server';

import { readAuthSession } from '@/auth/session';
import { requireWorkspaceContext } from '@/auth/workspace';
import { completeSlackConnect } from '@/core/connectors/connect';
import { getEnv } from '@/env';

/** The structured failure line — one event, one reason code, no secrets. */
function logConnectFailure(code: string, reason: string): void {
  console.error(JSON.stringify({ event: 'slack_connect_failed', code, reason }));
}

/** The Connectors-page redirect; the reason code rides along for the run log. */
function redirectToConnectors(request: NextRequest, flag: string, reason?: string): NextResponse {
  const url = new URL('/connectors', request.nextUrl.origin);
  url.searchParams.set('connect', flag);
  if (reason) url.searchParams.set('reason', reason);
  return NextResponse.redirect(url);
}

export async function GET(request: NextRequest) {
  // Slack's decline of the install (the person left the permission screen
  // without allowing) arrives as error=... with no code. It is refused
  // before the connect flow runs — there is nothing to verify or exchange.
  if (request.nextUrl.searchParams.get('error')) {
    return redirectToConnectors(request, 'slack-failed', 'declined');
  }
  // A sign-in that did not last through Slack's screen: return the person
  // to sign-in with `next` back here, so the flow continues after they
  // sign in again instead of a silent stranding in the inbox.
  if (!(await readAuthSession())) {
    const signIn = new URL('/sign-in', request.nextUrl.origin);
    signIn.searchParams.set('next', '/connectors?connect=slack-failed&reason=session_ended');
    return NextResponse.redirect(signIn);
  }
  const { db, organizationId, userId } = await requireWorkspaceContext();
  const env = getEnv();
  const result = await completeSlackConnect(db, env, {
    organizationId,
    state: request.nextUrl.searchParams.get('state'),
    code: request.nextUrl.searchParams.get('code'),
    connectedById: userId,
    redirectUri: `${env.appUrl}/api/connectors/slack/callback`,
  });
  if (!result.ok) {
    logConnectFailure(result.code ?? 'unexpected', result.reason);
    return redirectToConnectors(request, 'slack-failed', result.code ?? 'unexpected');
  }
  return redirectToConnectors(request, 'slack-connected');
}
