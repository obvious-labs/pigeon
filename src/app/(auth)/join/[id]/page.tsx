import type { Metadata } from 'next';

import { readAuthSession } from '@/auth/session';
import { personDisplayName } from '@/core/shared/names';
import { getInvitationDetail } from '@/core/team/data';
import { getDb } from '@/db';
import { getEnv } from '@/env';

import { JoinScreen } from './join-screen';
import './join.css';

export const metadata: Metadata = { title: 'Join the workspace' };

/**
 * /join/[id] — the invitation link's landing page (W-61, W-79): the emails'
 * "Join Bird Seed" button points here. Public: most visitors arrive signed
 * out. Signed-in visitors whose session email does not match the invitation
 * are refused on the page, never by silently claiming the link for the
 * wrong person.
 */
export default async function JoinPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const search = await searchParams;
  const session = await readAuthSession();
  const detail = await getInvitationDetail(getDb(), id);
  if (!detail) {
    return <JoinScreen state="unusable" invitationId={id} />;
  }

  // DB-2, same rule as the sign-in page: without Google OAuth credentials
  // the Join with Google option never renders. getEnv is cached, so this
  // reads the parsed environment once, not per request.
  const env = getEnv();
  const googleEnabled = Boolean(env.googleClientId && env.googleClientSecret);

  const { invitation, workspaceName, inviterName, inviterEmail } = detail;
  // The inviter's row can predate the create-hook that fills names (W-79):
  // a blank name derives from the address here, so every state below — the
  // invitation line, the used-link "ask" line — draws a person, never a
  // blank. An inviter with no row at all stays undefined for the screen's
  // own "a teammate" / "the person who invited you" fallbacks.
  const inviter = personDisplayName(inviterName, inviterEmail ?? '') || undefined;
  if (invitation.status !== 'pending' || invitation.expiresAt.getTime() <= Date.now()) {
    return (
      <JoinScreen
        state="unusable"
        invitationId={id}
        inviterName={inviter}
        email={invitation.email}
      />
    );
  }
  if (session && session.user.email.toLowerCase() !== invitation.email.toLowerCase()) {
    return (
      <JoinScreen
        state="mismatch"
        invitationId={id}
        inviterName={inviter}
        email={invitation.email}
      />
    );
  }

  if (!session) {
    // A signed-out click has just asked for the sign-in email (the action
    // redirects back with ?sent=1): the invitation is still live, so the
    // screen says the link is on its way — the sent words from /sign-in.
    const sent = typeof search['sent'] === 'string';
    return (
      <JoinScreen
        state={sent ? 'link-sent' : 'signed-out'}
        invitationId={id}
        inviterName={inviter}
        email={invitation.email}
        workspaceName={workspaceName}
        googleEnabled={googleEnabled}
      />
    );
  }

  // The accept action redirected here when the workspace has no open seat
  // (B-4): the invitation stays live — the person can join once a seat
  // opens — so the screen names the fix, not the used-or-expired words.
  if (typeof search['full'] === 'string') {
    return (
      <JoinScreen
        state="full"
        invitationId={id}
        inviterName={inviter}
        email={invitation.email}
        workspaceName={workspaceName}
      />
    );
  }

  return (
    <JoinScreen
      state="ready"
      invitationId={id}
      inviterName={inviter}
      email={invitation.email}
      workspaceName={workspaceName}
      googleEnabled={googleEnabled}
    />
  );
}
