import type { Metadata } from 'next';

import { Card } from '@design/components/Card';
import { Avatar } from '@design/components/Avatar';
import { PersonRow } from '@design/patterns/team/person-row/PersonRow';
import { requireWorkspaceContext } from '@/auth/workspace';
import { initialsOf, personDisplayName } from '@/core/shared/names';
import { invitationSentWords } from '@/core/team/service';
import { listMembersWithUsers, listPendingInvitations } from '@/core/team/data';

import { InviteForm } from './invite-form';
import { sendInviteAction } from './send-invite-action';
import { RevokeInvitationButton, TeamMemberControls } from './team-manage';
import {
  changeMemberRoleAction,
  removeMemberAction,
  revokeInvitationAction,
} from './manage-actions';
import './team.css';

export const metadata: Metadata = { title: 'Team' };

/**
 * The Team page (track 8, W-60): the roster and the invite card, the
 * prototype's /team screen. Every read is scoped to the session person's
 * workspace — an invitation list from another workspace is unreachable by
 * construction, because the query starts from requireWorkspaceContext (W-63).
 */

/** The prototype's avatar pairs, cycled by the member's id. */
const AVATAR_PALETTE = [
  { fill: '#C9CFD9', ink: '#15171C' },
  { fill: '#5B3FD9', ink: '#FFFFFF' },
  { fill: '#15171C', ink: '#F2F3EF' },
  { fill: '#F28C28', ink: '#15171C' },
  { fill: '#0B7A66', ink: '#FFFFFF' },
] as const;

function avatarFor(id: string): { fill: string; ink: string } {
  const hash = [...id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length] ?? AVATAR_PALETTE[0];
}

/**
 * The roster's role words: the ownership distinction always shows (A2 —
 * a role change must be visible in the roster), with the person's job
 * title beside it when the row carries one.
 */
function rosterRoleWords(role: string, jobTitle: string | null): string {
  if (role !== 'owner') return jobTitle ?? role;
  return jobTitle ? `${jobTitle} · Owner` : 'Owner';
}

export default async function TeamPage() {
  const { db, organizationId, member: viewer } = await requireWorkspaceContext();
  const [members, invitations] = await Promise.all([
    listMembersWithUsers(db, organizationId),
    listPendingInvitations(db, organizationId),
  ]);
  const now = new Date();

  // The owner renders the controls (track A); a member sees the same
  // roster with none (track B meets the gate server-side, not here).
  const isOwner = viewer.role === 'owner';
  // The signed-in owner may act on their own row (remove or demote self,
  // A6) only while a second owner remains; the last owner's row renders
  // no self-destruct path at all (A5) — and the service refuses it anyway.
  const anotherOwnerExists = members.some(
    (person) => person.role === 'owner' && person.memberId !== viewer.id,
  );

  return (
    <div className="team">
      <h1 className="team-title">Team</h1>
      <div className="team-band">
        <section aria-label="Team members" className="team-members">
          <Card>
            {members.map((person) => {
              const colors = avatarFor(person.userId);
              // Magic-link rows created before the auth create-hook filled
              // names at the source carry an empty name (W-60): derive it
              // from the address so the member card never draws a blank.
              const name = personDisplayName(person.name, person.email);
              return (
                <PersonRow
                  key={person.memberId}
                  avatar={
                    <Avatar fill={colors.fill} ink={colors.ink}>
                      {initialsOf(name)}
                    </Avatar>
                  }
                  name={name}
                  role={rosterRoleWords(person.role, person.jobTitle)}
                  email={person.email}
                  actions={
                    isOwner ? (
                      <TeamMemberControls
                        memberId={person.memberId}
                        name={name}
                        role={person.role === 'owner' ? 'owner' : 'member'}
                        canAct={person.memberId !== viewer.id || anotherOwnerExists}
                        removeMember={removeMemberAction}
                        changeRole={changeMemberRoleAction}
                      />
                    ) : undefined
                  }
                />
              );
            })}
          </Card>
        </section>
        <div className="team-side">
          <section aria-label="Invite a colleague" className="team-invite">
            <div className="pg-card pg-card--ink pg-on-ink team-invite-card">
              <h2>Invite a colleague</h2>
              <p>They get an email and join with one click.</p>
              <InviteForm action={sendInviteAction} />
            </div>
          </section>
          <section aria-labelledby="team-invitations-heading">
            <Card>
              <h2 id="team-invitations-heading" className="team-head">
                Invitations
              </h2>
              {invitations.length === 0 ? (
                <p className="team-empty">Nobody is invited yet.</p>
              ) : (
                invitations.map((row) => (
                  <div className="team-invitation" key={row.id}>
                    <code>{row.email}</code>
                    <span>{invitationSentWords(row.createdAt, now, row.inviterName)}</span>
                    {isOwner ? (
                      <RevokeInvitationButton
                        invitationId={row.id}
                        email={row.email}
                        revokeInvitation={revokeInvitationAction}
                      />
                    ) : null}
                  </div>
                ))
              )}
            </Card>
          </section>
        </div>
      </div>
    </div>
  );
}
