/**
 * The retention sweep (issue #332): one daily pass over every workspace
 * whose owner set a retention window, deleting the completed
 * conversations older than each workspace's own window and recording
 * each deletion through the #331 recorder in the same transaction. A
 * workspace without a window gets no pass: nothing is deleted on a
 * clock unless an owner asked for it. A checker runs it on demand with
 * the environment's CRON_SECRET as a bearer token (decision 0007: every
 * schedule has an off-production on-demand trigger; the guard is
 * `../authorize`).
 */
import { getDb } from '@/db';
import { sweepRetentionEverywhere } from '@/core/workspace/retention';
import { cronGuard } from '../authorize';

export async function GET(request: Request): Promise<Response> {
  const denied = cronGuard(request);
  if (denied) return denied;
  return Response.json(await sweepRetentionEverywhere(getDb()));
}
