/**
 * The pending-send dispatch (W-24, W-26): Vercel cron runs it every minute
 * and it sends every approved draft whose undo window has closed, then
 * reports the count. A checker runs it on demand with the environment's
 * CRON_SECRET as a bearer token (decision 0007: every schedule has an
 * off-production on-demand trigger; the guard is `../authorize`).
 */
import { amiLiveConnectorsForOrganization } from '@/core/ami/connectors';
import { dispatchDueDrafts } from '@/core/ami/send';
import { getDb } from '@/db';
import { cronGuard } from '../authorize';

export async function GET(request: Request): Promise<Response> {
  const denied = cronGuard(request);
  if (denied) return denied;
  // Each draft's send builds its own connector set from its organization's
  // stored tokens: one cron sweep serves every workspace (Gmail's consent
  // token W-39, Slack's bot token C-11).
  const result = await dispatchDueDrafts(getDb(), amiLiveConnectorsForOrganization);
  return Response.json(result);
}
