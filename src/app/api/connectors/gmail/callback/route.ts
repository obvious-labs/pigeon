/**
 * GET /api/connectors/gmail/callback — Google (or the emulated connector in
 * sandbox/CI) returns here after the consent trip. A thin edge: the session
 * (and the idempotent workspace resolution) identifies the workspace, the
 * setup domain owns the exchange, and the browser lands back on setup.
 */
import { NextResponse, type NextRequest } from 'next/server';

import { requireAuthSession } from '@/auth/session';
import { completeGmailConsent } from '@/core/setup/service';
import { ensureWorkspaceForUser } from '@/auth/workspace';
import { getDb } from '@/db';
import { getEnv } from '@/env';

export async function GET(request: NextRequest) {
  const session = await requireAuthSession();
  const db = getDb();
  const env = getEnv();
  const organization = await ensureWorkspaceForUser(db, {
    id: session.user.id,
    email: session.user.email,
  });
  const result = await completeGmailConsent(db, {
    env,
    organizationId: organization.id,
    code: request.nextUrl.searchParams.get('code') ?? undefined,
    state: request.nextUrl.searchParams.get('state') ?? undefined,
  });
  // The service speaks in app paths; NextResponse.redirect demands absolute
  // URLs, so the route (which knows the request origin) resolves the path.
  // A refusal sentence rides the ?error= param — dropping it (the original
  // behavior) turned every consent failure, including the wrong-account
  // refusal, into a silent trip back to step 1 (2026-12-09). The typed
  // address (AL-10) rides ?address= the same way: step 1 re-fills the field
  // with what the person already said instead of making them retype it.
  const target = new URL(result.redirectTo, request.nextUrl.origin);
  if (result.error) {
    target.searchParams.set('error', result.error);
  }
  if (result.typedAddress) {
    target.searchParams.set('address', result.typedAddress);
  }
  return NextResponse.redirect(target);
}
