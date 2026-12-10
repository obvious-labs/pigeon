/**
 * The Gmail history-sync poll (OD-5, D3): every minute, every workspace
 * with a connected gmail connector reads its mailbox changes since its
 * stored cursor and files them through the shared intake. A checker runs
 * it on demand with the environment's CRON_SECRET as a bearer token
 * (decision 0007: every schedule has an off-production on-demand trigger).
 */
import { getDb } from '@/db';
import { syncGmailEverywhere } from '@/core/gmail-sync/service';
import { cronGuard } from '../authorize';

export async function GET(request: Request): Promise<Response> {
  const denied = cronGuard(request);
  if (denied) return denied;
  // One workspace's failure is logged inside the sweep and does not stop
  // the others (D4); its cursor is unchanged, so the next minute retries.
  const result = await syncGmailEverywhere(getDb());
  return Response.json(result);
}
