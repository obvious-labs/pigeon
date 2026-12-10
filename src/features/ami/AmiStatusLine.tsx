'use client';

import { useEffect, useState } from 'react';

import { statusLineWords } from './view';
import { browserViewerZone } from './viewer-zone';

export interface AmiStatusLineProps {
  /**
   * The request header's zone (TZ-1) — the zone the server drew
   * `initialLine` in, and the floor when the browser names no usable
   * zone. Required: a clock that silently falls back to the runtime zone
   * is the #302 defect class.
   */
  timeZone: string;
  paused: boolean;
  /** The person the paused header names (W-43); Ami's own pause never shows. */
  pausedBy: string;
  pausedAt: Date | null;
  /** The org's setupFinishedAt — the on-duty line's real release moment. */
  onDutySince: Date | null;
  /**
   * The words the server rendered (in `timeZone`): the hydration-safe
   * start, so the first client render draws exactly the server's HTML.
   */
  initialLine: string;
}

/**
 * The Ami header's status line (the paused stamp or the on-duty line) as
 * a client leaf (todo_A5kNVApy): it starts on the server's words and
 * re-words itself in the browser's own Intl zone after mount, because
 * Vercel's `x-vercel-ip-timezone` is the egress IP's geo zone — an
 * Eastern browser behind a datacenter egress reads the egress's zone,
 * which is how the deployed page rendered exactly UTC-8. The reword runs
 * in an effect, never during the hydration render, so React never
 * compares against differing HTML.
 */
export function AmiStatusLine({
  timeZone,
  paused,
  pausedBy,
  pausedAt,
  onDutySince,
  initialLine,
}: AmiStatusLineProps) {
  const [line, setLine] = useState(initialLine);

  useEffect(() => {
    const browserZone = browserViewerZone();
    if (browserZone === null || browserZone === timeZone) return;
    setLine(
      statusLineWords(browserZone, {
        paused,
        pausedBy,
        pausedAt,
        onDutySince,
      }),
    );
  }, [timeZone, paused, pausedBy, pausedAt, onDutySince]);

  return <span className="ami-head-sub">{line}</span>;
}
