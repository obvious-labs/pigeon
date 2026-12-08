import { connection } from 'next/server';

import { pingDatabase } from '@/core/health';
import { getDb } from '@/db';

type HealthState = 'ok' | 'down';

const OK_TEXT = 'All birds flying';
const DOWN_TEXT = 'Status check failing';

/**
 * The footer's status line, driven by the database check behind /api/health
 * (OD-1). The check runs at request time, so the dot and words never come
 * from static markup: connection() opts every page with a footer out of
 * static prerender, and it sits outside the try/catch on purpose so Next's
 * dynamic signal is never swallowed. pingDatabase rejects when the database
 * answers wrongly or cannot be reached; that becomes the honest fallback
 * with the warning dot, not an error page (P-2, decision 0012).
 */
export async function FooterStatus({ variant }: { variant: 'home' | 'doc' }) {
  await connection();
  let state: HealthState = 'ok';
  try {
    await pingDatabase(getDb());
  } catch (error) {
    console.error('Status line: the database did not answer.', error);
    state = 'down';
  }

  const factClass = variant === 'home' ? 'site-footer-fact' : 'cl-footer-fact';
  const dotClass = variant === 'home' ? 'site-footer-dot' : 'cl-footer-dot';

  return (
    <span className={factClass} data-status={state}>
      <span aria-hidden="true" className={dotClass} />
      {state === 'ok' ? OK_TEXT : DOWN_TEXT}
    </span>
  );
}
