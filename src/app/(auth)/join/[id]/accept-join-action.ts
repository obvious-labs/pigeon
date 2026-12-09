'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';

import { getAuth } from '@/auth';
import { readAuthSession } from '@/auth/session';
import { acceptInvitation } from '@/core/team/service';
import { defaultBillingConnector } from '@/core/billing/connector';
import { getDb } from '@/db';
import { getEnv } from '@/env';
import { getInvitationDetail } from '@/core/team/data';

/**
 * The "Join <workspace>" server action (W-61, W-79): the app edge for one
 * acceptance. The session names the actor — a form field never does — and
 * the service verifies the invitation's email against it. Server actions
 * carry Next's origin check, which a bare POST route would not. Every
 * outcome lands on a page: success to the inbox, anything else back to the
 * link, which renders the prototype's used-or-expired words.
 *
 * ActionResult exemption (OD10-10, written down): every outcome is a
 * whole-page redirect — no envelope for a client to draw.
 */
export async function acceptInvitationAction(invitationId: string): Promise<void> {
  // Zod first (OD10-10): a hand-forged id never reaches the service. The
  // refusal is the link page's own used-or-expired words — this edge's
  // every outcome is a redirect, so there is no envelope to draw
  // (the OD10-10 exemption, written down).
  if (!z.string().min(1).max(200).safeParse(invitationId).success) {
    redirect('/join/');
  }
  const session = await readAuthSession();
  if (!session) {
    // Signed out again (cookie expired between render and click): finish
    // signing in first, then land back on the link.
    redirect(`/sign-in?next=${encodeURIComponent(`/join/${invitationId}`)}`);
  }

  // The billing adapter carries the join's Stripe seat sync (B-6) — the
  // mode-resolved connector, the same seam the billing page's edges use.
  const { billing } = await defaultBillingConnector();
  const result = await acceptInvitation(getDb(), billing, {
    invitationId,
    actingEmail: session.user.email,
  });
  if (!result.ok) {
    // Out of seats (B-4): the link stays live — the invitation is still
    // pending — so the screen names the fix instead of the generic
    // used-or-expired words.
    redirect(
      result.outcome === 'over_seats' ? `/join/${invitationId}?full=1` : `/join/${invitationId}`,
    );
  }
  redirect('/inbox/all');
}

/**
 * The signed-out half of one-click join (W-61). The invitation id is the
 * only credential this action sees — and an id leaks (the inviter chooses
 * the address, and the inviter's own team screen carries the id in its
 * payload) — so the id may spend an email, never mint a session: the action
 * asks Better Auth's real magic-link sign-in endpoint to email the invited
 * address and lands the person back on the link. The emailed link stays the
 * only proof of the address; its click signs the recipient in (single use,
 * 15 minutes) and the acceptance runs against that session.
 *
 * ActionResult exemption (OD10-10, written down): every outcome is a
 * whole-page redirect — no envelope for a client to draw.
 */
export async function joinInvitationAction(invitationId: string): Promise<void> {
  // Same Zod gate as the accept path (OD10-10): the id may spend an
  // email, never more.
  if (!z.string().min(1).max(200).safeParse(invitationId).success) {
    redirect('/join/');
  }
  const existing = await readAuthSession();
  if (existing) {
    // Signed in after all (cookie landed between render and click): the
    // accept path is the one-click path.
    await acceptInvitationAction(invitationId);
  }

  const detail = await getInvitationDetail(getDb(), invitationId);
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

  // Same-origin POST to the real sign-in endpoint, carrying the action
  // request's own headers — Better Auth's origin check reads them.
  const requestHeaders = await headers();
  const origin = requestHeaders.get('origin') ?? getEnv().appUrl;
  const requested = await getAuth().handler(
    new Request(new URL('/api/auth/sign-in/magic-link', origin), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({
        email: invitation.email,
        callbackURL: `/join/${invitationId}`,
        errorCallbackURL: `/join/${invitationId}`,
      }),
    }),
  );
  if (!requested.ok) {
    // The send was refused (an email fault, a rate limit): back to the link
    // page, where the person can press Join again.
    redirect(`/join/${invitationId}`);
  }
  // The sign-in link is on its way to the invited address; the page says so.
  redirect(`/join/${invitationId}?sent=1`);
}
