/**
 * The checker's merged-PR simulation (K-9): mark a
 * flock's linked issue shipped — what a merged pull request writes —
 * then run the landing check for its workspace on the spot. Guarded by
 * the same CRON_SECRET bearer as the scheduled jobs; a checker runs it
 * off the clock to land a flock on demand without waiting five minutes.
 */
import { flockLiveConnectors, gmailConnectorForWorkspace } from '@/core/flocks/connectors';
import { simulateFlockMerge } from '@/core/flocks/service';
import { getDb } from '@/db/index';
import { cronGuard } from '../authorize';

export async function POST(request: Request): Promise<Response> {
  const denied = cronGuard(request);
  if (denied) return denied;
  let body: { flockId?: string };
  try {
    body = (await request.json()) as { flockId?: string };
  } catch {
    return Response.json({ error: 'Send JSON with a flockId.' }, { status: 400 });
  }
  if (!body.flockId) {
    return Response.json({ error: 'Send JSON with a flockId.' }, { status: 400 });
  }
  const result = await simulateFlockMerge(
    getDb(),
    async (db, organizationId) => ({
      // D-1: the workspace's own Slack row is read inside the builder —
      // the organization is only known here, and a workspace without
      // Slack connected sends no Slack connector at all.
      ...(await flockLiveConnectors(db, organizationId)).delivery,
      gmail: await gmailConnectorForWorkspace(getDb(), organizationId),
    }),
    { flockId: body.flockId },
  );
  if (!result.ok) {
    return Response.json({ error: result.reason }, { status: 404 });
  }
  return Response.json(result);
}
