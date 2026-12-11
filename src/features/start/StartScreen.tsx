'use client';

import { useState } from 'react';

import { Button } from '@design/components/Button';
import { Card } from '@design/components/Card';
import { Field } from '@design/components/Field';

import { PigeonMark } from '@design/components/Brand';
import { runAction } from '@/core/shared/run-action';
import type { ActionResult } from '@/core/shared/action-result';
import {
  DELETE_ACCOUNT_EMAIL_MISMATCH,
  deleteAccountFieldLabel,
  deleteAccountWordsWorkspaceless,
} from '@/core/account/deletion';
import { DeleteAccountDialog } from '@/features/account/DeleteAccountDialog';

/**
 * The create-or-join screen (S-3, the account-deletion re-walk's F-B): the
 * designed state for a signed-in person who holds no workspace. Creating is
 * one field and one button; joining is a pointer to the emailed
 * invitation's link, the only door an invitation has. The screen replaces
 * the silent respawn: after the last workspace is deleted this is what the
 * person sees, and nothing comes back into being without their word.
 *
 * The account controls (the F-G finding) sit below the create-or-join
 * card: a person whose last workspace is gone owns their account still,
 * and the settings routes that carry the signed-in controls redirect
 * them straight back here. The words are the account menu's, the
 * deletion dialog the security hub's own; the create-or-join actions
 * stay the screen's primaries.
 */
export function StartScreen({
  email,
  create,
  signOut,
  deleteAccount,
}: {
  /** The signed-in person's address, for the invitation sentence. */
  email: string;
  /** The app edge's creation action: the one workspace-creation edge. */
  create: (typedName: string) => Promise<ActionResult<{ url: string }>>;
  /** The app edge's sign-out, the shell's own act (W-11). */
  signOut: () => Promise<void>;
  /** The app edge's workspaceless deletion act (F-G). */
  deleteAccount: {
    run: (input: { typedEmail: string }) => Promise<ActionResult<null>>;
  };
}) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [deletingOpen, setDeletingOpen] = useState(false);

  const createWorkspace = async () => {
    setCreating(true);
    try {
      const result = await runAction(() => create(name));
      if (!result.ok) {
        setError(result.error);
        return;
      }
      // A full navigation: the session's whole context changes with the
      // first workspace, and the setup wizard owns what comes next.
      window.location.assign(result.data.url);
    } finally {
      setCreating(false);
    }
  };

  const signOutAndLeave = () =>
    signOut().then(() => {
      // The shell's own pattern (W-11): a full reload so no cached view
      // of the signed-in state survives the session.
      window.location.assign('/sign-in');
    });

  return (
    <div className="start-screen">
      <div className="start-brand">
        <PigeonMark onInk={false} />
      </div>
      <h1 className="pg-t-page start-heading">Welcome to Pigeon</h1>
      <p className="pg-t-lead start-lead">
        One shared inbox for your team. Start a workspace of your own, or join the one your
        invitation points to.
      </p>
      <Card>
        <Field
          id="start-workspace-name"
          label="Workspace name"
          state={error ? 'error' : 'default'}
          error={error ?? undefined}
        >
          <input
            id="start-workspace-name"
            className="pg-input"
            type="text"
            placeholder="Acme"
            value={name}
            maxLength={60}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && name.trim() !== '') {
                void createWorkspace();
              }
            }}
          />
        </Field>
        <div className="start-actions">
          <Button size="lg" disabled={creating || name.trim() === ''} onClick={createWorkspace}>
            Create workspace
          </Button>
        </div>
        <p className="pg-t-meta start-join-hint">
          Joining a team instead? Open the invitation email sent to {email} and follow its link.
          Your account reaches every workspace you are invited to; a workspace is created only when
          you name one here.
        </p>
      </Card>
      <Card className="start-account">
        <h2 className="pg-t-heading">Your account</h2>
        <p className="pg-t-meta start-account-email">Signed in as {email}</p>
        <div className="start-account-actions">
          <Button tone="quiet" onClick={() => void signOutAndLeave()}>
            Sign out
          </Button>
          <Button tone="quiet" onClick={() => setDeletingOpen(true)}>
            Delete your account
          </Button>
        </div>
      </Card>
      {deletingOpen && (
        <DeleteAccountDialog
          onClose={() => setDeletingOpen(false)}
          words={deleteAccountWordsWorkspaceless()}
          confirmToken={email}
          fieldLabel={deleteAccountFieldLabel(email)}
          mismatchNote={DELETE_ACCOUNT_EMAIL_MISMATCH}
          run={(typedEmail) => deleteAccount.run({ typedEmail })}
        />
      )}
    </div>
  );
}
