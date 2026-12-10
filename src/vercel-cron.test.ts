/**
 * The cron config's Hobby ceiling (DB-3, OD-11 decision D-04): Vercel Hobby
 * runs a cron at most once a day, so the manifest may carry no entry more
 * frequent than daily. The freshness-sensitive sweeps ride the intake
 * request through the kicks (`src/core/jobs/kicks.ts`) instead, and the
 * daily crons catch up whatever a quiet day missed.
 *
 * The test reads the committed `vercel.json` — the manifest Vercel actually
 * runs — rather than the source manifest in `scripts/vercel/config.ts`, so
 * a forgotten `pnpm vercel:sync` fails here too.
 */
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

interface VercelManifest {
  crons?: Array<{ path: string; schedule: string }>;
}

const manifest = JSON.parse(
  readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'),
) as VercelManifest;

/** True when a cron schedule fires at most once a day: exact minute and hour fields. */
function dailyOrSlower(schedule: string): boolean {
  const fields = schedule.trim().split(/\s+/);
  return fields.length === 5 && /^\d+$/.test(fields[0]!) && /^\d+$/.test(fields[1]!);
}

describe('the Vercel cron manifest (DB-3)', () => {
  it('carries no entry more frequent than daily', () => {
    for (const cron of manifest.crons ?? []) {
      expect(dailyOrSlower(cron.schedule), `${cron.path} runs "${cron.schedule}"`).toBe(true);
    }
  });

  it('ami-dispatch is not scheduled; it kicks from the intake request', () => {
    const paths = (manifest.crons ?? []).map((cron) => cron.path);
    expect(paths).not.toContain('/api/cron/ami-dispatch');
  });

  it('the daily catch-up, Gmail sync and flock landing crons remain', () => {
    const paths = (manifest.crons ?? []).map((cron) => cron.path);
    expect(paths).toContain('/api/cron/ami-catch-up');
    expect(paths).toContain('/api/cron/gmail-sync');
    expect(paths).toContain('/api/cron/flock-landings');
  });
});
