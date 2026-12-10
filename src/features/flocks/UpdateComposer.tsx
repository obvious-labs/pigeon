'use client';

import { useState } from 'react';

import { Button } from '@design/components/Button';
import { Field } from '@design/components/Field';
import {
  SAID_SO_FAR_EXPLAINER,
  WRITE_UPDATE_LABEL,
  updateSentNotice,
} from '../../core/flocks/copy';
import type { ActionResult } from '@/core/shared/action-result';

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
  send: (flockId: string, body: string) => Promise<ActionResult<{ sent: number; failed: number }>>;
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
      setNotice(result.error);
      return;
    }
    setBody('');
    setOpen(false);
    setNotice(
      result.data.failed > 0
        ? `${updateSentNotice(result.data.sent)} ${result.data.failed} notes weren't delivered.`
        : updateSentNotice(result.data.sent),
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
      <Field label={WRITE_UPDATE_LABEL} id={`fl-update-${flockId}`} hint={SAID_SO_FAR_EXPLAINER}>
        <textarea
          className="pg-input"
          id={`fl-update-${flockId}`}
          rows={4}
          value={body}
          onChange={(event) => setBody(event.target.value)}
        />
      </Field>
      <div className="fl-actions">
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
        <Button disabled={busy} onClick={sendUpdate}>
          {busy ? 'Sending…' : 'Send the update'}
        </Button>
      </div>
    </div>
  );
}
