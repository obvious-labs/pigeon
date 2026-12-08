import { readAuthSession } from '@/auth/session';
import { getInvitationDetail } from '@/data-access/team';
import { getDb } from '@/db';

import { JoinScreen } from './join-screen';
import './join.css';

/**
 * /join/[id] — the invitation link's landing page (W-61, W-79): the emails'
 * "Join Bird Seed" button points here. Public: most visitors arrive signed
 * out. Signed-in visitors whose session email does not match the invitation
 * are refused on the page, never by silently claiming the link for the
 * wrong person.
 */
export default async function JoinPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await readAuthSession();
  const detail = await getInvitationDetail(getDb(), id);
  if (!detail) {
    return <JoinScreen state="unusable" invitationId={id} />;
  }

  const { invitation, workspaceName, inviterName } = detail;
  if (invitation.status !== 'pending' || invitation.expiresAt.getTime() <= Date.now()) {
    return (
      <JoinScreen
        state="unusable"
        invitationId={id}
        inviterName={inviterName}
        email={invitation.email}
      />
    );
  }
  if (session && session.user.email.toLowerCase() !== invitation.email.toLowerCase()) {
    return (
      <JoinScreen
        state="mismatch"
        invitationId={id}
        inviterName={inviterName}
        email={invitation.email}
      />
    );
  }

  return (
    <JoinScreen
      state={session ? 'ready' : 'signed-out'}
      invitationId={id}
      inviterName={inviterName}
      email={invitation.email}
      workspaceName={workspaceName}
    />
  );
}
