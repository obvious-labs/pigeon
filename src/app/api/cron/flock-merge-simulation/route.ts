/**
 * The checker's merged-PR simulation (K-9, BUILD-NOTES recipe): mark a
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
  const { delivery } = flockLiveConnectors();
  const result = await simulateFlockMerge(
    getDb(),
    async (_db, organizationId) => ({
      gmail: await gmailConnectorForWorkspace(getDb(), organizationId),
      ...(delivery.slack ? { slack: delivery.slack } : {}),
    }),
    { flockId: body.flockId },
  );
  if (!result.ok) {
    return Response.json({ error: result.reason }, { status: 404 });
  }
  return Response.json(result);
}
