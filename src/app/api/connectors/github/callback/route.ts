/**
 * GET /api/connectors/github/callback — the installed GitHub App returns here
 * after the install trip (W-56). A thin edge: the session identifies the
 * workspace, the connectors domain proves the install by minting a token and
 * records the connection, and the browser lands back on the Connectors page.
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
  });
  const flag = result.ok ? 'github-connected' : 'github-failed';
  return NextResponse.redirect(new URL(`/connectors?connect=${flag}`, request.nextUrl.origin));
}
