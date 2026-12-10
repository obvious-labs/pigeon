'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

import type { ActionResult } from '@/core/shared/action-result';
import { Button } from '@design/components/Button';
import { Switch } from '@design/components/Switch';

/**
 * The header's pause/resume acts (OD10-09): the interactive leaf of the
 * Ami screen's header. Pause and resume flip the header and every
 * screen's status line; the refresh re-renders the server screen with the
 * new state (W-43).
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

  const pauseOrResume = () => {
    startTransition(async () => {
      if (paused) {
        await onResume();
      } else {
        await onPause();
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
    </div>
  );
}
