import { timingSafeEqual } from 'node:crypto';

import { getEnv } from '@/env';

/**
 * The one guard every cron route runs first (decision 0007): Vercel cron
 * sends its secret as a bearer token, and a checker sends the same to run
 * the job on demand off the clock. With no secret configured the route
 * refuses loudly — a missing secret must be a 503 a checker sees, never a
 * silently skipped job. The comparison is timing-safe; the header is
 * attacker-controlled.
 */
export function cronGuard(request: Request): Response | null {
  const secret = getEnv().cronSecret;
  if (secret === undefined) {
    return Response.json(
      { error: 'CRON_SECRET is not set in this environment; the job cannot authenticate.' },
      { status: 503 },
    );
  }
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(request.headers.get('authorization') ?? '');
  const matches = given.length === expected.length && timingSafeEqual(given, expected);
  if (!matches) return Response.json({ error: 'Unauthorized.' }, { status: 401 });
  return null;
}
