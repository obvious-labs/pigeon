/**
 * GET /api/connectors/github/callback — the installed GitHub App returns here
 * after the install trip (W-56). A thin edge: the session identifies the
 * workspace, the connectors domain verifies the signed state, proves the
 * user can access the installation (a user-authorization code plus
 * GET /user/installations — the install-token mint alone proves nothing
 * about the requester), records the connection, and the browser lands back
 * on the Connectors page.
 */
import { NextResponse, type NextRequest } from 'next/server';

import { requireAuthSession } from '@/auth/session';
import { completeGithubConnect } from '@/core/connectors/connect';
import { resolveWorkspaceId } from '@/core/workspace';
import { getDb } from '@/db';
import { getEnv } from '@/env';

export async function GET(request: NextRequest) {
  const session = await requireAuthSession();
  const db = getDb();
  const env = getEnv();
  const organizationId = await resolveWorkspaceId(db, session.user.id);
  const installationId = request.nextUrl.searchParams.get('installation_id');
  if (!installationId) {
    return NextResponse.redirect(
      new URL('/connectors?connect=github-failed', request.nextUrl.origin),
    );
  }
  const result = await completeGithubConnect(db, env, {
    organizationId,
    installationId,
    connectedById: session.user.id,
    state: request.nextUrl.searchParams.get('state') ?? undefined,
    code: request.nextUrl.searchParams.get('code') ?? undefined,
  });
  const flag = result.ok ? 'github-connected' : 'github-failed';
  return NextResponse.redirect(new URL(`/connectors?connect=${flag}`, request.nextUrl.origin));
}
