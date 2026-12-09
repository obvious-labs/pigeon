/**
 * The flock landing check (decision 0007, K-9): Vercel cron runs it every
 * five minutes and it lands every in-the-air flock whose linked issue's
 * pull request merged, sending one personal note per person. A checker
 * runs it on demand with the environment's CRON_SECRET — the recipe lives
 * in docs/BUILD-NOTES.md.
 */
import { flockLandingsConnectors } from '@/core/flocks/connectors';
import { checkAllFlockLandings } from '@/core/flocks/service';
import { getDb } from '@/db/index';
import { cronGuard } from '../authorize';

export async function GET(request: Request): Promise<Response> {
  const denied = cronGuard(request);
  if (denied) return denied;
  const { github, delivery } = flockLandingsConnectors();
  if (github === null) {
    // Decision 0008: no real GitHub adapter in v1, so on a production
    // deploy the sweep has nothing to ask. The sweep never calls GitHub
    // itself (the merge-simulation route records the shipped status), so
    // the run is a logged skip, not an error.
    console.warn('[flock-landings] skipped: no real GitHub adapter in this mode');
    return Response.json({ skipped: 'github-adapter', landed: [], notes: 0, failed: 0 });
  }
  const result = await checkAllFlockLandings(getDb(), github, delivery);
  return Response.json(result);
}
