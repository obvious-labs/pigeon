'use client';

import { useState } from 'react';

import { Button } from '@design/components/Button';
import { SORT_INITIAL_VERDICT, SORT_SAMPLES } from '@/core/ami/sandbox';
import { SORT_TRY_FAILED } from '@/core/shared/error-words';

/**
 * The "Try the sorting" sandbox (W-48): the tune prototype's dark panel
 * with three sample messages, a typed message, and a "Would land in"
 * verdict. The panel opens on the prototype's example verdict; a sample
 * click or "Try it" runs the workspace's real Ami model through the
 * passed edge and draws the hole's own words as the why. A client leaf
 * (OD10-09): the settings screen composes it from the server.
 */
export function SortingSandbox({
  trySorting,
}: {
  trySorting: (text: string) => Promise<{ holeName: string; why: string; next: string }>;
}) {
  const [selected, setSelected] = useState<number | null>(0);
  const [typed, setTyped] = useState('');
  const [verdict, setVerdict] = useState<{ holeName: string; why: string; next: string }>(
    SORT_INITIAL_VERDICT,
  );
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const run = async (text: string, sampleIndex: number | null) => {
    setRunning(true);
    setError(null);
    try {
      const result = await trySorting(text);
      setVerdict(result);
      setSelected(sampleIndex);
    } catch {
      // Surface the failure in the panel; the visitor can retry or type
      // another message. The server action's words stay in the log.
      setError(SORT_TRY_FAILED);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="pigeonhole-settings-panel pg-card--ink pg-on-ink">
      <div className="pigeonhole-settings-panel-head">
        <h2 className="pg-t-card">Try the sorting</h2>
        <span className="pigeonhole-settings-panel-line">
          Pick a message and see where it would land, and why.
        </span>
      </div>
      <fieldset className="pigeonhole-settings-samples" aria-label="Sample messages">
        {SORT_SAMPLES.map((sample, index) => (
          <button
            key={sample}
            type="button"
            className="pg-sample"
            aria-pressed={selected === index}
            disabled={running}
            onClick={() => void run(`"${sample}"`, index)}
          >
            &quot;{sample}&quot;
          </button>
        ))}
      </fieldset>
      <div className="pg-field pigeonhole-settings-typed">
        <label className="pg-t-label" htmlFor="pigeonhole-settings-typed">
          Or type a message
        </label>
        <input
          id="pigeonhole-settings-typed"
          className="pg-input"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && typed.trim() !== '' && !running) {
              void run(typed, null);
            }
          }}
        />
      </div>
      <div className="pigeonhole-settings-try">
        <Button
          tone="secondary"
          disabled={typed.trim() === '' || running}
          onClick={() => void run(typed, null)}
        >
          Try it
        </Button>
      </div>
      <div className="pg-result" role="status" aria-live="polite">
        {error ? (
          <span className="pigeonhole-settings-result-why">{error}</span>
        ) : (
          <>
            <span className="pg-t-label">Would land in</span>
            <span className="pg-t-result pigeonhole-settings-result-name">{verdict.holeName}</span>
            <span className="pigeonhole-settings-result-why">{verdict.why}</span>
            <span className="pigeonhole-settings-result-next">{verdict.next}</span>
          </>
        )}
      </div>
    </div>
  );
}
