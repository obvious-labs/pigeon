'use client';

import { useState } from 'react';

import { Button } from '@design/components/Button';
import { Dialog, DialogScrim } from '@design/components/Dialog';
import { Field } from '@design/components/Field';

import type { ActionResult } from '@/core/shared/action-result';
import {
  DELETE_ACCOUNT_CONFIRM,
  deleteAccountTitle,
  workspaceNameMatches,
} from '@/core/account/deletion';

/**
 * The one account-deletion dialog (issue #332, the F-G finding): the
 * security hub's card and the /start screen's account controls open the
 * same dialog, so both deletions carry the same honest words, the same
 * typed confirmation and the same full navigation home. What varies per
 * surface, the confirmation token (the workspace's name there, the
 * person's email here) and the sentences naming it, arrives as props,
 * drawn from the deletion core at each call site so neither surface can
 * drift from the server's gate. The parent owns the open state: the
 * dialog unmounts closed, which resets the typed confirmation.
 */
export function DeleteAccountDialog({
  onClose,
  words,
  confirmToken,
  fieldLabel,
  mismatchNote,
  run,
}: {
  /** Closes the dialog, exactly as Escape does (the Dec 9 contract). */
  onClose: () => void;
  /** The dialog's body: what goes, and that there is no way back. */
  words: string;
  /** The exact value the typed confirmation must match; the trim forgives a stray space around a paste, nothing else. */
  confirmToken: string;
  /** The field's label: what to type. */
  fieldLabel: string;
  /** The sentence under the field while what is typed does not match yet. */
  mismatchNote: string;
  /** The app edge's deletion act; the server re-checks every gate. */
  run: (typedValue: string) => Promise<ActionResult<null>>;
}) {
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const fieldId = 'delete-account-confirm';
  const matches = workspaceNameMatches(typed, confirmToken);

  const deleteAccount = async () => {
    setDeleting(true);
    try {
      const result = await run(typed);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      // The account is gone, this session with it: a full navigation,
      // not a refresh, so the signed-out root sends the browser to
      // sign-in instead of re-rendering a page that no longer exists.
      window.location.assign('/');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <DialogScrim />
      <Dialog
        title={deleteAccountTitle()}
        alert
        // Escape closes an alert exactly as Cancel does (the Dec 9
        // decision): the library owns the gesture, the parent owns the
        // state it closes.
        onClose={onClose}
        actions={
          <>
            <Button tone="quiet" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={() => void deleteAccount()} disabled={!matches || deleting}>
              {DELETE_ACCOUNT_CONFIRM}
            </Button>
          </>
        }
      >
        <p>{words}</p>
        <Field
          label={fieldLabel}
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
            {mismatchNote}
          </p>
        )}
      </Dialog>
    </>
  );
}
