/**
 * GET /api/connectors/notion/callback — Notion returns here after the OAuth
 * consent trip (W-55, decision 0019). A thin edge: the session identifies
 * the workspace, the connectors domain verifies the signed state, exchanges
 * the code, counts the pages shared with the integration through the
 * read-only search endpoint, records the connection, and the browser lands
 * back on the Connectors page.
 */
import { NextResponse, type NextRequest } from 'next/server';

import { requireWorkspaceContext } from '@/auth/workspace';
import { completeNotionConnect } from '@/core/connectors/connect';
import { getEnv } from '@/env';

export async function GET(request: NextRequest) {
  const { db, organizationId, userId } = await requireWorkspaceContext();
  const env = getEnv();
  const result = await completeNotionConnect(db, env, {
    organizationId,
    state: request.nextUrl.searchParams.get('state'),
    code: request.nextUrl.searchParams.get('code'),
    connectedById: userId,
    redirectUri: `${env.appUrl}/api/connectors/notion/callback`,
  });
  const flag = result.ok ? 'notion-connected' : 'notion-failed';
  return NextResponse.redirect(new URL(`/connectors?connect=${flag}`, request.nextUrl.origin));
}
