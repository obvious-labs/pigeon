/**
 * The flock landing check (decision 0007, K-9): Vercel cron runs it every
 * five minutes and it lands every in-the-air flock whose linked issue's
 * pull request merged, sending one personal note per person. A checker
 * runs it on demand with the environment's CRON_SECRET as a bearer token
 * (decision 0007: every schedule has an off-production on-demand trigger).
 */
import { flockLandingsConnectors } from '@/core/flocks/connectors';
import { checkAllFlockLandings } from '@/core/flocks/service';
import { getDb } from '@/db/index';
import { cronGuard } from '../authorize';

export async function GET(request: Request): Promise<Response> {
  const denied = cronGuard(request);
  if (denied) return denied;
  const wiring = flockLandingsConnectors(getDb());
  // E-1: email notes leave the workspace's own mailbox, so the sweep builds
  // each workspace's Gmail connector from its own stored consent token —
  // the same per-workspace shape the GitHub builder already uses.
  const result = await checkAllFlockLandings(
    getDb(),
    wiring.githubConnectorForWorkspace,
    async (_db, organizationId) => ({
      gmail: await wiring.gmailConnectorForWorkspace(organizationId),
      ...(wiring.delivery.slack ? { slack: wiring.delivery.slack } : {}),
    }),
  );
  return Response.json(result);
}
