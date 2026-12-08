'use server';

import { redirect } from 'next/navigation';

import { readAuthSession } from '@/auth/session';
import { acceptInvitation } from '@/core/team/service';
import { getDb } from '@/db';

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
