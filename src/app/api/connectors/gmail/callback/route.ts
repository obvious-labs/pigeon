/**
 * GET /api/connectors/gmail/callback — Google (or the emulated connector in
 * sandbox/CI) returns here after the consent trip. A thin edge: the session
 * (and the idempotent workspace resolution) identifies the workspace, the
 * setup domain owns the exchange, and the browser lands back on the page the
 * trip began on (/connectors for a Connectors-page trip, setup otherwise).
 *
 * The session edge is read, not required (the Dec 10
 * session-takeover repro): a consent trip that arrives without a session
 * must not silently become a sign-in. The old shape redirected to /sign-in
 * bare — dropping the trip's code and state — and the Google sign-in that
 * followed then signed the browser into whichever Pigeon account owned the
 * chosen identity. The redirect still goes to /sign-in (a genuine sign-in
 * attempt keeps its behavior, and the session itself is never touched by
 * this route), but the trip's origin rides `next` so the person comes back
 * to the Connectors page instead of stranding wherever sign-in defaults.
 */
import { NextResponse, type NextRequest } from 'next/server';

import { readAuthSession } from '@/auth/session';
import { completeGmailConsent, verifyConsentOrigin } from '@/core/setup/service';
import { WorkspaceMissingError, getOrganization, getWorkspaceIdForUser } from '@/core/workspace';
import { getDb } from '@/db';
import { getEnv } from '@/env';

export async function GET(request: NextRequest) {
  const env = getEnv();
  const session = await readAuthSession();
  if (!session) {
    // Verify the trip's signed state to learn where it began; an unverifiable
    // state says nothing, and the plain sign-in return stands.
    const rawState = request.nextUrl.searchParams.get('state');
    const next = rawState ? verifyConsentOrigin(rawState, env) : undefined;
    const signIn = new URL('/sign-in', request.nextUrl.origin);
    if (next) signIn.searchParams.set('next', next);
    return NextResponse.redirect(signIn);
  }
  const db = getDb();
  // S-3: resolve only, never create. A consent trip without a workspace is
  // a broken or mid-onboarding account; inventing one here spawned phantom
  // workspaces the person never named. The consent flow's own missing
  // workspace error answers the caller.
  const organization = await getWorkspaceIdForUser(db, session.user.id).then((id) => {
    if (!id) throw new WorkspaceMissingError(session.user.id);
    return getOrganization(db, id);
  });
  if (!organization) {
    throw new WorkspaceMissingError(session.user.id);
  }
  const result = await completeGmailConsent(db, {
    env,
    organizationId: organization.id,
    sessionUserId: session.user.id,
    code: request.nextUrl.searchParams.get('code') ?? undefined,
    state: request.nextUrl.searchParams.get('state') ?? undefined,
  });
  // The service speaks in app paths; NextResponse.redirect demands absolute
  // URLs, so the route (which knows the request origin) resolves the path.
  // A refusal sentence rides the ?error= param — dropping it (the original
  // behavior) turned every consent failure, including the wrong-account
  // refusal, into a silent trip back to step 1 (2026-12-09). The typed
  // address rides ?address= the same way: step 1 re-fills the field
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
