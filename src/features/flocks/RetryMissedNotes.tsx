'use client';

import { useState } from 'react';

import { Button } from '../../../design/system/components/Button';
import { RETRY_MISSED_NOTES_LABEL } from '../../core/flocks/copy';

/**
 * The partial card's retry affordance (K-11): one button sends the same
 * note once more, only to the people whose note was not delivered.
 */
export function RetryMissedNotes({
  flockId,
  missedCount,
  retry,
}: {
  flockId: string;
  missedCount: number;
  retry: (flockId: string) => Promise<{ ok: boolean; sent?: number; failed?: number }>;
}) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function retryNow() {
    setBusy(true);
    const result = await retry(flockId);
    setBusy(false);
    if (!result.ok) {
      setNotice('The retry could not run. Try again.');
      return;
    }
    setNotice(
      result.failed && result.failed > 0
        ? `${result.sent} of the missed notes went out. ${result.failed} still could not be delivered.`
        : `The missed notes went out. All ${result.sent} were delivered.`,
    );
  }

  return (
    <div className="fl-stack">
      {notice ? <p className="fl-body">{notice}</p> : null}
      <Button tone="secondary" disabled={busy} onClick={retryNow}>
        {busy ? 'Sending…' : `${RETRY_MISSED_NOTES_LABEL} ${missedCount}`}
      </Button>
    </div>
  );
}
