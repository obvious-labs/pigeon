'use client';

import { useState } from 'react';

import { Button } from '@design/components/Button';
import { Card } from '@design/components/Card';
import { Field } from '@design/components/Field';

import { PigeonMark } from '@design/components/Brand';
import { runAction } from '@/core/shared/run-action';
import type { ActionResult } from '@/core/shared/action-result';

/**
 * The create-or-join screen (S-3, the account-deletion re-walk's F-B): the
 * designed state for a signed-in person who holds no workspace. Creating is
 * one field and one button; joining is a pointer to the emailed
 * invitation's link, the only door an invitation has. The screen replaces
 * the silent respawn: after the last workspace is deleted this is what the
 * person sees, and nothing comes back into being without their word.
 */
export function StartScreen({
  email,
  create,
}: {
  /** The signed-in person's address, for the invitation sentence. */
  email: string;
  /** The app edge's creation action: the one workspace-creation edge. */
  create: (typedName: string) => Promise<ActionResult<{ url: string }>>;
}) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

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
    </div>
  );
}
