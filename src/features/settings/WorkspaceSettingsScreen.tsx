'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { Button } from '@design/components/Button';
import { Card } from '@design/components/Card';
import { Dialog, DialogScrim } from '@design/components/Dialog';
import { Field } from '@design/components/Field';
import { renameFormState } from './view';
import type { ActionResult } from '@/core/shared/action-result';
import {
  DELETE_WORKSPACE_CONFIRM,
  DELETE_WORKSPACE_MISMATCH,
  deleteWorkspaceFieldLabel,
  deleteWorkspaceTitle,
  deleteWorkspaceWords,
  workspaceNameMatches,
} from '@/core/workspace/deletion';
import {
  RETENTION_CHOICES,
  RETENTION_OFF_CHOICE,
  RETENTION_TITLE,
  retentionChoiceLabel,
  retentionWords,
} from '@/core/workspace/retention';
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
  /**
   * The owner-only workspace export (issue #332): the action that builds
   * the JSON file and either hands it back inline or emails a link.
   * Omitted for members, who see no card: the export is not theirs to
   * ask for.
   */
  exportData?: {
    run: () => Promise<
      ActionResult<{ delivery: 'inline'; json: string; filename: string } | { delivery: 'email' }>
    >;
  };
  /**
   * The owner-only retention window (issue #332): the current window in
   * days, or null while it is off (the default), and the owner-gated
   * action that writes it. Omitted for members, who see no card: the
   * clock is not theirs to set; the action's owner gate refuses them
   * server-side either way.
   */
  retention?: {
    days: number | null;
    set: (input: { days: number | null }) => Promise<ActionResult<{ days: number | null }>>;
  };
  /**
   * The owner-only workspace deletion (issue #332): the action behind the
   * one destructive act over the workspace itself. The dialog's typed
   * confirmation is the workspace's name. Omitted for members, who see no
   * card: the act is not theirs; the action's owner gate refuses them
   * server-side either way.
   */
  deleteWorkspace?: {
    run: (input: { typedName: string }) => Promise<ActionResult<null>>;
  };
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
  exportData,
  retention,
  deleteWorkspace,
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
      {exportData && <ExportCard {...exportData} />}
      {retention && <RetentionCard days={retention.days} set={retention.set} />}
      {deleteWorkspace && (
        <DeleteWorkspaceCard workspaceName={currentName} run={deleteWorkspace.run} />
      )}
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

/**
 * The export card (issue #332): one quiet act with the words before it —
 * what the file holds, who gets it, and how it arrives. A small export
 * downloads at once; a large one emails the owner a link, and the notice
 * says so, because a click that turns into "check your inbox" must say
 * that is what happened.
 */
function ExportCard({
  run,
}: {
  run: () => Promise<
    ActionResult<{ delivery: 'inline'; json: string; filename: string } | { delivery: 'email' }>
  >;
}) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const result = await run();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (result.data.delivery === 'email') {
        setNotice(
          'The export is too big to download directly. We emailed you a download link; it works for 24 hours.',
        );
        return;
      }
      // The inline path: hand the JSON to the browser as a download.
      const blob = new Blob([result.data.json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = result.data.filename;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setNotice('The export downloaded as a JSON file.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <fieldset className="workspace-settings-method">
        <legend className="workspace-settings-method-title">Export workspace data</legend>
        <p className="workspace-settings-method-line">
          One JSON file with every conversation and message, the people and their roles, and the
          workspace&apos;s settings. Nothing is deleted; the file holds customer conversations, so
          keep it somewhere safe.
        </p>
        {notice && (
          <p className="workspace-settings-method-line" role="status">
            {notice}
          </p>
        )}
        {error && (
          <p className="pg-field-error" role="alert">
            {error}
          </p>
        )}
        <div className="workspace-settings-actions">
          <Button tone="quiet" onClick={() => void start()} disabled={busy}>
            {busy ? 'Building the export…' : 'Export workspace data'}
          </Button>
        </div>
      </fieldset>
    </Card>
  );
}

/**
 * The workspace deletion card (issue #332): the one destructive act over
 * the workspace itself, quiet at the foot of the owner's settings. The
 * dialog's words come from the deletion core so the card and the server's
 * gate draw the same sentences; typing the workspace's name arms the
 * confirm button, and the server checks the match again.
 */
function DeleteWorkspaceCard({
  workspaceName,
  run,
}: {
  workspaceName: string;
  run: (input: { typedName: string }) => Promise<ActionResult<null>>;
}) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const fieldId = 'delete-workspace-confirm';
  const matches = workspaceNameMatches(typed, workspaceName);

  const deleteWorkspace = async () => {
    setDeleting(true);
    try {
      const result = await run({ typedName: typed });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      // The workspace is gone with this session's context: a full
      // navigation, so the signed-in root finds no workspace and sends
      // the browser onward instead of re-rendering a page that no
      // longer exists.
      window.location.assign('/');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Card>
        <fieldset className="workspace-settings-method">
          <legend className="workspace-settings-method-title">Delete this workspace</legend>
          <p className="workspace-settings-method-line">
            Deletes every member&apos;s access, every pending invitation, every connector and the
            credentials they hold, every conversation and message, the Ami configuration, and this
            workspace&apos;s security log. Your own account is not deleted. There is no way back.
          </p>
          <div className="workspace-settings-actions">
            <Button tone="quiet" onClick={() => setOpen(true)}>
              Delete this workspace
            </Button>
          </div>
        </fieldset>
      </Card>
      {open && (
        <>
          <DialogScrim />
          <Dialog
            title={deleteWorkspaceTitle(workspaceName)}
            alert
            // Escape closes an alert exactly as Cancel does (the Dec 9
            // decision): the library owns the gesture, the card owns the
            // state it closes.
            onClose={() => setOpen(false)}
            actions={
              <>
                <Button tone="quiet" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={() => void deleteWorkspace()} disabled={!matches || deleting}>
                  {DELETE_WORKSPACE_CONFIRM}
                </Button>
              </>
            }
          >
            <p>{deleteWorkspaceWords(workspaceName)}</p>
            <Field
              label={deleteWorkspaceFieldLabel(workspaceName)}
              id={fieldId}
              state={error ? 'error' : 'default'}
              error={error ?? undefined}
            >
              <input
                id={fieldId}
                className="pg-input"
                value={typed}
                autoComplete="off"
                aria-invalid={error ? true : undefined}
                onChange={(event) => {
                  setTyped(event.target.value);
                  setError(null);
                }}
              />
            </Field>
            {error ? null : (
              <p id={`${fieldId}-note`} style={{ color: 'var(--text-secondary)', margin: 0 }}>
                {DELETE_WORKSPACE_MISMATCH}
              </p>
            )}
          </Dialog>
        </>
      )}
    </>
  );
}

/**
 * The retention card (issue #332): the owner's choice of a window, or
 * off, which is the default. The radio choice pattern is the sign-in
 * method card's; an unchanged selection leaves Save disabled, and a
 * refusal sentence draws under the choices. The card sits before the
 * workspace deletion: a clock on conversations is deliberate, and the
 * words say what the sweep deletes and where it is recorded.
 */
function RetentionCard({
  days,
  set,
}: {
  days: number | null;
  set: (input: { days: number | null }) => Promise<ActionResult<{ days: number | null }>>;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState<number | null>(days);
  const [chosen, setChosen] = useState<number | null>(days);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const unchanged = chosen === saved;
  const formName = 'settings-retention';

  const save = async () => {
    setSaving(true);
    try {
      const result = await set({ days: chosen });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setError(null);
      setSaved(chosen);
      // The sweep reads the same organization row.
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <fieldset className="workspace-settings-method">
        <legend className="workspace-settings-method-title">{RETENTION_TITLE}</legend>
        <p className="workspace-settings-method-line">{retentionWords()}</p>
        <div className="pg-field">
          <label className="workspace-settings-choice">
            <input
              type="radio"
              name={formName}
              value="off"
              checked={chosen === null}
              onChange={() => setChosen(null)}
            />
            {RETENTION_OFF_CHOICE}
            <span className="workspace-settings-choice-line">
              Nothing is deleted on a clock. You delete conversations yourself.
            </span>
          </label>
          {RETENTION_CHOICES.map((choice) => (
            <label key={choice} className="workspace-settings-choice">
              <input
                type="radio"
                name={formName}
                value={choice}
                checked={chosen === choice}
                onChange={() => setChosen(choice)}
              />
              {retentionChoiceLabel(choice)}
              <span className="workspace-settings-choice-line">
                The daily sweep deletes completed conversations older than {choice} days, and the
                security log records what left.
              </span>
            </label>
          ))}
        </div>
        {error && (
          <p className="pg-field-error" role="alert">
            {error}
          </p>
        )}
        <div className="workspace-settings-actions">
          <Button onClick={() => void save()} disabled={unchanged || saving}>
            {saving ? 'Saving…' : 'Save retention window'}
          </Button>
        </div>
      </fieldset>
    </Card>
  );
}
