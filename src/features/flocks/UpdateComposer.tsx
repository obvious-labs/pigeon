'use client';

import { useState } from 'react';

import { Button } from '../../../design/system/components/Button';
import { Field } from '../../../design/system/components/Field';
import { WRITE_UPDATE_LABEL } from '../../core/flocks/copy';

/**
 * The update composer (K-12): one written update goes to every member
 * once, on their own channel. The notice after sending names the count,
 * including the partial count when some deliveries fail.
 */
export function UpdateComposer({
  flockId,
  people,
  send,
}: {
  flockId: string;
  people: number;
  send: (
    flockId: string,
    body: string,
  ) => Promise<{ ok: true; sent: number; failed: number } | { ok: false; reason: string }>;
}) {
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function sendUpdate() {
    if (!body.trim()) {
      return;
    }
    setBusy(true);
    const result = await send(flockId, body.trim());
    setBusy(false);
    if (!result.ok) {
      setNotice(result.reason);
      return;
    }
    setBody('');
    setOpen(false);
    setNotice(
      result.failed > 0
        ? `Update sent to ${result.sent} people. ${result.failed} notes weren't delivered.`
        : `Update sent to ${result.sent} people.`,
    );
  }

  if (!open) {
    return (
      <div className="fl-stack">
        {notice ? <p className="fl-body">{notice}</p> : null}
        <Button tone="secondary" onClick={() => setOpen(true)}>
          {WRITE_UPDATE_LABEL} {people}
        </Button>
      </div>
    );
  }
  return (
    <div className="fl-stack">
      {notice ? <p className="fl-body">{notice}</p> : null}
      <Field
        label={WRITE_UPDATE_LABEL}
        id={`fl-update-${flockId}`}
        hint="Goes to every person in this flock, in the conversation they started."
      >
        <textarea
          className="pg-input"
          id={`fl-update-${flockId}`}
          rows={4}
          value={body}
          onChange={(event) => setBody(event.target.value)}
        />
      </Field>
      <div className="fl-actions">
        <Button disabled={busy} onClick={sendUpdate}>
          {busy ? 'Sending…' : 'Send the update'}
        </Button>
        <Button
          tone="quiet"
          disabled={busy}
          onClick={() => {
            setOpen(false);
            setNotice(null);
          }}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}
