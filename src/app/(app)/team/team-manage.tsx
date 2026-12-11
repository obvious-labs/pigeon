'use client';

import { useId, useState } from 'react';
import { useRouter } from 'next/navigation';

import { Button } from '@design/components/Button';
import { Dialog, DialogScrim } from '@design/components/Dialog';
import { MenuItem, MenuPopover } from '@design/components/Menu';
import type { ActionResult } from '@/core/shared/action-result';
import { runAction } from '@/core/shared/run-action';

/**
 * The Team screen's owner controls (OD-19 WP2): each roster row's Manage
 * menu (change role, remove member) and each invitation row's Revoke
 * button, every destructive step behind a Dialog alert in the house
 * pattern (billing's Cancel Flock, the disconnect dialogs). Actions
 * arrive as props so this client module binds no app server actions;
 * a refusal draws in the dialog that asked for the decision.
 */

type TeamRole = 'member' | 'owner';

export interface TeamMemberControlsProps {
  memberId: string;
  name: string;
  /** The member row's actual role, not the display string. */
  role: TeamRole;
  /**
   * True when the viewer may act on this row. The signed-in owner's own
   * row passes it only while a second owner exists (A6); the last owner
   * renders no self-destruct path at all (A5).
   */
  canAct: boolean;
  removeMember: (memberId: string) => Promise<ActionResult<null>>;
  changeRole: (memberId: string, role: TeamRole) => Promise<ActionResult<null>>;
}

/** Which confirmation is open, if any: one at a time per row. */
type OpenDialog = 'role' | 'remove' | null;

export function TeamMemberControls({
  memberId,
  name,
  role,
  canAct,
  removeMember,
  changeRole,
}: TeamMemberControlsProps) {
  const router = useRouter();
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();

  if (!canAct) return null;

  const nextRole: TeamRole = role === 'owner' ? 'member' : 'owner';
  const makeRoleTitle = nextRole === 'owner' ? `Make ${name} an owner?` : `Make ${name} a member?`;

  const run = (action: () => Promise<ActionResult<null>>) => {
    setSaving(true);
    try {
      void runAction(action).then((result) => {
        if (!result.ok) {
          // The service's refusal words draw where the decision was asked.
          setError(result.error);
          return;
        }
        setDialog(null);
        router.refresh();
      });
    } finally {
      setSaving(false);
    }
  };

  const close = () => {
    setDialog(null);
    setError(null);
  };

  return (
    <>
      <MenuPopover
        trigger={(props) => (
          <Button {...props} tone="quiet" size="sm" aria-label={`Manage ${name}`}>
            Manage
          </Button>
        )}
        label={`Manage ${name}`}
      >
        <MenuItem
          onClick={() => {
            setError(null);
            setDialog('role');
          }}
        >
          {nextRole === 'owner' ? `Make ${name} an owner` : `Make ${name} a member`}
        </MenuItem>
        <MenuItem
          onClick={() => {
            setError(null);
            setDialog('remove');
          }}
        >
          Remove member
        </MenuItem>
      </MenuPopover>

      {dialog === 'role' ? (
        <>
          <DialogScrim />
          <Dialog
            title={makeRoleTitle}
            alert
            describedBy={error ? errorId : undefined}
            actions={
              <>
                <Button tone="quiet" onClick={close}>
                  Cancel
                </Button>
                <Button disabled={saving} onClick={() => run(() => changeRole(memberId, nextRole))}>
                  {nextRole === 'owner' ? 'Make an owner' : 'Make a member'}
                </Button>
              </>
            }
          >
            <p className="team-dialog-line">
              {nextRole === 'owner'
                ? 'Owners can invite and remove teammates, change roles, and manage billing and connectors.'
                : 'They will no longer be able to manage the team or the workspace’s settings.'}
            </p>
            {error ? (
              <p id={errorId} className="team-dialog-error" role="alert">
                {error}
              </p>
            ) : null}
          </Dialog>
        </>
      ) : null}

      {dialog === 'remove' ? (
        <>
          <DialogScrim />
          <Dialog
            title={`Remove ${name}?`}
            alert
            describedBy={error ? errorId : undefined}
            actions={
              <>
                <Button tone="quiet" onClick={close}>
                  Cancel
                </Button>
                <Button disabled={saving} onClick={() => run(() => removeMember(memberId))}>
                  Remove member
                </Button>
              </>
            }
          >
            <p className="team-dialog-line">
              They lose access to this workspace immediately, and their sign-in here ends. Nothing
              else is deleted.
            </p>
            {error ? (
              <p id={errorId} className="team-dialog-error" role="alert">
                {error}
              </p>
            ) : null}
          </Dialog>
        </>
      ) : null}
    </>
  );
}

export interface RevokeInvitationProps {
  invitationId: string;
  email: string;
  revokeInvitation: (invitationId: string) => Promise<ActionResult<null>>;
}

/** An invitation row's Revoke button and its confirmation (criterion A3's UI). */
export function RevokeInvitationButton({
  invitationId,
  email,
  revokeInvitation,
}: RevokeInvitationProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();

  const revoke = () => {
    setSaving(true);
    void runAction(() => revokeInvitation(invitationId)).then((result) => {
      setSaving(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setOpen(false);
      router.refresh();
    });
  };

  if (!open) {
    return (
      <Button
        tone="quiet"
        size="sm"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        Revoke
      </Button>
    );
  }

  return (
    <>
      <DialogScrim />
      <Dialog
        title="Revoke invitation?"
        alert
        describedBy={error ? errorId : undefined}
        actions={
          <>
            <Button
              tone="quiet"
              onClick={() => {
                setOpen(false);
                setError(null);
              }}
            >
              Cancel
            </Button>
            <Button disabled={saving} onClick={() => void revoke()}>
              Revoke invitation
            </Button>
          </>
        }
      >
        <p className="team-dialog-line">
          {email} can no longer join with this link. You can invite them again any time.
        </p>
        {error ? (
          <p id={errorId} className="team-dialog-error" role="alert">
            {error}
          </p>
        ) : null}
      </Dialog>
    </>
  );
}
