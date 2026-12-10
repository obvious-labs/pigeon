'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { Button } from '@design/components/Button';
import { Dialog, DialogScrim } from '@design/components/Dialog';
import { Field } from '@design/components/Field';
import { EMPTY_NOTE_ERROR } from '@/core/feedback/copy';
import type { ActionResult } from '@/core/shared/action-result';
import './feedback.css';

export interface NewNoteDialogProps {
  /** The app edge's server action, passed down so features import no app code. */
  sendNote: (body: string) => Promise<ActionResult<null>>;
}

/**
 * The "New note" flow (W-82): the exact dialog the flock prototype draws.
 * An empty note is refused client-side, and the server refuses it again —
 * the field error says what to do (Q-4). A sent note lands at the top of
 * the list as "Received", which the refresh renders "just now".
 */
export function NewNoteDialog({ sendNote }: NewNoteDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const fieldId = 'fb-note-text';

  const close = () => {
    setOpen(false);
    setBody('');
    setError(null);
  };

  const send = async () => {
    if (!body.trim()) {
      setError(EMPTY_NOTE_ERROR);
      return;
    }
    setSending(true);
    try {
      const result = await sendNote(body);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      close();
      router.refresh();
    } finally {
      setSending(false);
    }
  };

  if (!open) {
    return (
      <Button tone="secondary" onClick={() => setOpen(true)}>
        New note
      </Button>
    );
  }

  return (
    <>
      <DialogScrim />
      <Dialog
        title="New note"
        // Escape joins Cancel (CK-7): the library Dialog fires onClose on
        // the key; without this prop the press reached nobody.
        onClose={close}
        actions={
          <>
            <Button tone="quiet" onClick={close}>
              Cancel
            </Button>
            <Button disabled={sending} onClick={send}>
              Send note
            </Button>
          </>
        }
      >
        <p className="fb-note-meta">
          Tell the people who make Pigeon what should be different. Your team sees it here too.
        </p>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <Field
            id={fieldId}
            label="Your note"
            state={error ? 'error' : 'default'}
            error={error ?? undefined}
          >
            <textarea
              id={fieldId}
              className="pg-input"
              rows={4}
              autoFocus
              aria-invalid={error ? true : undefined}
              value={body}
              onChange={(event) => {
                setBody(event.target.value);
                if (error) {
                  setError(null);
                }
              }}
            />
          </Field>
        </form>
      </Dialog>
    </>
  );
}
