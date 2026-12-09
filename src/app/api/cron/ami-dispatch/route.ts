/**
 * The pending-send dispatch (W-24, W-26): Vercel cron runs it every minute
 * and it sends every approved draft whose undo window has closed, then
 * reports the count. A checker runs it on demand with the environment's
 * CRON_SECRET — the recipe lives in docs/BUILD-NOTES.md.
 */
import { amiLiveConnectors } from '@/core/ami/connectors';
import { dispatchDueDrafts } from '@/core/ami/send';
import { getDb } from '@/db';
import { cronGuard } from '../authorize';

export async function GET(request: Request): Promise<Response> {
  const denied = cronGuard(request);
  if (denied) return denied;
  const result = await dispatchDueDrafts(getDb(), amiLiveConnectors());
  return Response.json(result);
}
