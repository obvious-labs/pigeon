'use client';

import { useEffect, useState } from 'react';

type HealthState = 'ok' | 'down';

const OK_TEXT = 'All birds flying';
const DOWN_TEXT = 'Pigeon is having trouble';

/**
 * The footer's status line, driven by /api/health (work order OD-1 rev 5).
 * It renders the healthy state on the server so the pages stay static, then
 * confirms the check once after mount and shows the fallback state only when
 * the check actually fails. When the network itself is unreachable, the check
 * also failed, so the fallback is the honest answer.
 */
export function FooterStatus({ variant }: { variant: 'home' | 'doc' }) {
  const [state, setState] = useState<HealthState>('ok');

  useEffect(() => {
    let settled = false;
    fetch('/api/health')
      .then((response) => {
        if (!response.ok) throw new Error(`Health check returned ${response.status}`);
      })
      .catch(() => {
        if (!settled) setState('down');
      });
    return () => {
      settled = true;
    };
  }, []);

  const factClass = variant === 'home' ? 'site-footer-fact' : 'cl-footer-fact';
  const dotClass = variant === 'home' ? 'site-footer-dot' : 'cl-footer-dot';

  return (
    <span className={factClass} data-status={state}>
      <span aria-hidden="true" className={dotClass} />
      {state === 'ok' ? OK_TEXT : DOWN_TEXT}
    </span>
  );
}
