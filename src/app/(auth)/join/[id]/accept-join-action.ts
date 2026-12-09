'use server';

import { randomBytes } from 'node:crypto';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';

import { getAuth, SIGN_IN_LINK_TTL_SECONDS } from '@/auth';
import { readAuthSession } from '@/auth/session';
import { personDisplayName } from '@/core/setup/naming';
import { acceptInvitation } from '@/core/team/service';
import { getDb } from '@/db';
import { getEnv } from '@/env';
import { getInvitationDetail } from '@/data-access/team';
import { insertMagicLinkVerification } from '@/data-access/setup';
import { parseSetCookieHeader, toCookieOptions } from 'better-auth/cookies';

/**
 * The "Join <workspace>" server action (W-61, W-79): the app edge for one
 * acceptance. The session names the actor — a form field never does — and
 * the service verifies the invitation's email against it. Server actions
 * carry Next's origin check, which a bare POST route would not. Every
 * outcome lands on a page: success to the inbox, anything else back to the
 * link, which renders the prototype's used-or-expired words.
 */
export async function acceptInvitationAction(invitationId: string): Promise<void> {
  const session = await readAuthSession();
  if (!session) {
    // Signed out again (cookie expired between render and click): finish
    // signing in first, then land back on the link.
    redirect(`/sign-in?next=${encodeURIComponent(`/join/${invitationId}`)}`);
  }

  const result = await acceptInvitation(getDb(), {
    invitationId,
    actingEmail: session.user.email,
  });
  if (!result.ok) {
    redirect(`/join/${invitationId}`);
  }
  redirect('/inbox/all');
}

/**
 * The signed-out half of one-click join (W-61): the invitation email already
 * proved the address — the link was sent to it and nothing else can produce
 * it — so the click signs the person in and accepts in the same action. No
 * second email, no verification step: "Press the button and you're in."
 *
 * The sign-in itself goes through Better Auth's real magic-link verify
 * endpoint, driven server-side: the same single-use verification row the
 * emailed link would carry, the same session creation, the same cookies —
 * copied onto this action's response. A forged POST to this action without
 * the invitation's id joins nothing; a valid id still only ever joins the
 * address the invitation was sent to.
 */
export async function joinInvitationAction(invitationId: string): Promise<void> {
  const existing = await readAuthSession();
  if (existing) {
    // Signed in after all (cookie landed between render and click): the
    // accept path is the one-click path.
    await acceptInvitationAction(invitationId);
  }

  const db = getDb();
  const detail = await getInvitationDetail(db, invitationId);
  const invitation = detail?.invitation;
  if (
    !detail ||
    !invitation ||
    invitation.status !== 'pending' ||
    invitation.expiresAt.getTime() <= Date.now()
  ) {
    // Used, expired or unknown: the link page renders the prototype's
    // used-or-expired words.
    redirect(`/join/${invitationId}`);
  }

  const token = randomBytes(24).toString('hex');
  await insertMagicLinkVerification(db, {
    token,
    email: invitation.email,
    name: personDisplayName(null, invitation.email),
    expiresAt: new Date(Date.now() + SIGN_IN_LINK_TTL_SECONDS * 1000),
  });

  // Verify server-side: the endpoint creates the user (the auth create-hook
  // fills the name), the session, and the cookies on its response.
  const requestHeaders = await headers();
  const origin = requestHeaders.get('origin') ?? getEnv().appUrl;
  const verifyUrl = new URL('/api/auth/magic-link/verify', origin);
  verifyUrl.searchParams.set('token', token);
  // A relative callback keeps the person on this origin; Better Auth allows
  // relative paths for callback URLs.
  verifyUrl.searchParams.set('callbackURL', `/join/${invitationId}`);
  const verified = await getAuth().handler(
    new Request(verifyUrl, { redirect: 'manual', headers: requestHeaders }),
  );
  const setCookies = verified.headers.getSetCookie();
  if (setCookies.length === 0 || !verified.headers.get('location')) {
    // The verify refused (unknown token, rate limit): back to the link page,
    // which still renders the live invitation.
    redirect(`/join/${invitationId}`);
  }

  // Copy the session cookies onto this action's response — the same writes
  // the nextCookies plugin makes for Better Auth's own routes.
  const cookieStore = await cookies();
  for (const setCookie of setCookies) {
    parseSetCookieHeader(setCookie).forEach((value, key) => {
      if (!key) return;
      cookieStore.set(key, value.value, toCookieOptions(value));
    });
  }

  const result = await acceptInvitation(db, {
    invitationId,
    actingEmail: invitation.email,
  });
  if (!result.ok) {
    // Lost a race — another tab accepted first. The link page says so.
    redirect(`/join/${invitationId}`);
  }
  redirect('/inbox/all');
}

