'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { Button } from '@design/components/Button';
import { Card } from '@design/components/Card';
import { Field } from '@design/components/Field';
import { renameFormState } from './view';
import type { ActionResult } from '@/core/shared/action-result';
import './workspace-settings.css';

export interface WorkspaceSettingsScreenProps {
  /** The workspace's current name, prefilled. */
  currentName: string;
  /** The app edge's rename server action (W-49), passed down so features import no app code. */
  rename: (name: string) => Promise<ActionResult<null>>;
  /**
   * The owner-only sign-in method control (issue #330): the workspace's
   * current required method and the owner-gated action that writes it.
   * Omitted for members, who see no card: the setting is not theirs.
   */
  signInMethod?: {
    required: 'google' | null;
    setRequired: (method: 'google' | null) => Promise<ActionResult<null>>;
  };
  /**
   * The owner-only link to the security log (issue #331). Omitted for
   * members, who see no card: the log is not theirs to read.
   */
  securityLogHref?: string;
}

/**
 * The workspace settings screen: the tune prototype's rename-workspace
 * state as a page — title "Rename workspace", the "Workspace name" field
 * prefilled, actions "Save name" and "Cancel" (Cancel discards the edit).
 * It wires the account menu's rename action, so the same one organization
 * row is written and every screen re-renders with the new name (W-49).
 *
 * For the workspace's owner the screen also carries the sign-in method
 * card (issue #330): "Any sign-in method", or "Google only", whose
 * refusal at sign-in is the honest copy on the sign-in screen.
 */
export function WorkspaceSettingsScreen({
  currentName,
  rename,
  signInMethod,
  securityLogHref,
}: WorkspaceSettingsScreenProps) {
  const router = useRouter();
  const [savedName, setSavedName] = useState(currentName);
  const [name, setName] = useState(currentName);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fieldId = 'settings-workspace-name';
  const form = renameFormState({ savedName, name, saving });

  const save = async () => {
    setSaving(true);
    try {
      const result = await rename(name);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setError(null);
      setSavedName(name);
      // The action revalidates the layout; the refresh picks the new name
      // up in the shell's menus too.
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="workspace-settings">
      <h1 className="pg-t-page">Rename workspace</h1>
      <Card>
        <Field
          label="Workspace name"
          id={fieldId}
          state={error ? 'error' : 'default'}
          error={error ?? undefined}
        >
          <input
            id={fieldId}
            className="pg-input"
            value={name}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${fieldId}-error` : undefined}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <div className="workspace-settings-actions">
          <Button
            tone="quiet"
            onClick={() => {
              setName(form.revertName);
              setError(null);
            }}
          >
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={form.saveDisabled}>
            Save name
          </Button>
        </div>
      </Card>
      {signInMethod && <SignInMethodCard {...signInMethod} />}
      {securityLogHref && signInMethod ? (
        <p className="workspace-settings-log-link">
          <Link href={securityLogHref}>View the security log</Link>
        </p>
      ) : null}
    </section>
  );
}

/**
 * The sign-in method card (issue #330): the workspace's requirement as a
 * radio choice, saved only through the owner-gated action. Unchanged
 * selections leave Save disabled; a refusal sentence draws under the
 * choices.
 */
function SignInMethodCard({
  required,
  setRequired,
}: {
  required: 'google' | null;
  setRequired: (method: 'google' | null) => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState<'google' | null>(required);
  const [chosen, setChosen] = useState<'google' | null>(required);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const unchanged = chosen === saved;
  const methodFormId = 'settings-sign-in-method-google';

  const save = async () => {
    setSaving(true);
    try {
      const result = await setRequired(chosen);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setError(null);
      setSaved(chosen);
      // The refusal copy at sign-in reads the same organization row.
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <fieldset className="workspace-settings-method">
        <legend className="workspace-settings-method-title">Sign-in method</legend>
        <p className="workspace-settings-method-line">
          Choose how people sign in to this workspace.
        </p>
        <div className="pg-field">
          <label className="workspace-settings-choice">
            <input
              type="radio"
              name="sign-in-method"
              value="any"
              checked={chosen === null}
              onChange={() => setChosen(null)}
            />
            Any sign-in method
            <span className="workspace-settings-choice-line">
              Email sign-in links and Google both work.
            </span>
          </label>
          <label className="workspace-settings-choice">
            <input
              id={methodFormId}
              type="radio"
              name="sign-in-method"
              value="google"
              checked={chosen === 'google'}
              onChange={() => setChosen('google')}
            />
            Google only
            <span className="workspace-settings-choice-line">
              Everyone must sign in with Google. Email sign-in links are refused, including links
              already sent.
            </span>
          </label>
        </div>
        {error && (
          <p className="pg-field-error" role="alert">
            {error}
          </p>
        )}
        <div className="workspace-settings-actions">
          <Button
            tone="quiet"
            onClick={() => {
              setChosen(saved);
              setError(null);
            }}
          >
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={unchanged || saving}>
            Save sign-in method
          </Button>
        </div>
      </fieldset>
    </Card>
  );
}
