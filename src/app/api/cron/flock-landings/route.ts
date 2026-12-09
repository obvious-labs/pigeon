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
  const wiring = flockLandingsConnectors(getDb());
  const result = await checkAllFlockLandings(
    getDb(),
    wiring.githubConnectorForWorkspace,
    wiring.delivery,
  );
  return Response.json(result);
}
