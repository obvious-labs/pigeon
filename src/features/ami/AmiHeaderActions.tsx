'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import type { ActionResult } from '@/core/shared/action-result';
import { Button } from '@design/components/Button';
import { Notice } from '@design/components/Notice';
import { Switch } from '@design/components/Switch';

/**
 * The header's pause/resume acts: the interactive leaf of the
 * Ami screen's header. Pause and resume flip the header and every
 * screen's status line; the refresh re-renders the server screen with the
 * new state (W-43). A refused act (B2) draws the designed words in place
 * under the control — never the error boundary the thrown refusal used to
 * crash into, never a silent no-op.
 */
export function AmiHeaderActions({
  paused,
  onPause,
  onResume,
}: {
  paused: boolean;
  onPause: () => Promise<ActionResult<null>>;
  onResume: () => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [refusal, setRefusal] = useState<string | null>(null);

  const pauseOrResume = () => {
    startTransition(async () => {
      setRefusal(null);
      const act = paused ? onResume : onPause;
      const result = await act();
      if (!result.ok) {
        setRefusal(result.error);
        return;
      }
      router.refresh();
    });
  };

  return (
    <div className="ami-header-actions">
      {paused ? (
        <div className="ami-pause-row">
          <Switch checked={false} aria-label="Ami on duty" onToggle={pauseOrResume} />
          <span className="ami-pause-word">Ami is paused</span>
          <Button onClick={pauseOrResume} disabled={pending}>
            Resume Ami
          </Button>
        </div>
      ) : (
        <Button
          tone="secondary"
          className="ami-header-button"
          onClick={pauseOrResume}
          disabled={pending}
        >
          Pause Ami
        </Button>
      )}
      {refusal ? <Notice tone="failure">{refusal}</Notice> : null}
    </div>
  );
}
