/**
 * GET /api/connectors/slack/callback — Slack returns here after the OAuth
 * install trip (W-53). A thin edge: the session identifies the workspace,
 * the connectors domain owns the exchange and the channel seeding, and the
 * browser lands back on the Connectors page with a one-word result flag.
 */
import { NextResponse, type NextRequest } from 'next/server';

import { requireAuthSession } from '@/auth/session';
import { completeSlackConnect } from '@/core/connectors/connect';
import { resolveWorkspaceId } from '@/core/workspace';
import { getDb } from '@/db';
import { getEnv } from '@/env';

export async function GET(request: NextRequest) {
  const session = await requireAuthSession();
  const db = getDb();
  const env = getEnv();
  const organizationId = await resolveWorkspaceId(db, session.user.id);
  const result = await completeSlackConnect(db, env, {
    organizationId,
    state: request.nextUrl.searchParams.get('state'),
    code: request.nextUrl.searchParams.get('code'),
    connectedById: session.user.id,
    redirectUri: `${env.appUrl}/api/connectors/slack/callback`,
  });
  const flag = result.ok ? 'slack-connected' : 'slack-failed';
  return NextResponse.redirect(new URL(`/connectors?connect=${flag}`, request.nextUrl.origin));
}
