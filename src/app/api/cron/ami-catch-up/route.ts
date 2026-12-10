/**
 * The catch-up sweep (W-33, and DB-3's one daily catch-up cron): two
 * halves in one pass. When Ami's model was down, intake still filed
 * every message, leaving conversations unsorted ("Needs you") — the
 * sweep re-runs the pipeline over every workspace with unsorted
 * conversations once the model is back: sorted, and drafted per the
 * hole's autonomy, without waiting for a person to touch them. And it
 * dispatches sends whose undo window closed with no further request:
 * the intake and approval kicks cover the busy hours (DB-3), this cron
 * covers a quiet day. A checker runs it on demand with the
 * environment's CRON_SECRET as a bearer token (decision 0007: every
 * schedule has an off-production on-demand trigger; the guard is
 * `../authorize`).
 */
import { answerUnsortedEverywhere } from '@/core/ami/answer';
import { dispatchDueDrafts } from '@/core/ami/send';
import { amiModel, amiLiveConnectorsForOrganization } from '@/core/ami/connectors';
import { getDb } from '@/db';
import { cronGuard } from '../authorize';

export async function GET(request: Request): Promise<Response> {
  const denied = cronGuard(request);
  if (denied) return denied;
  // The model builds per workspace: it sorts into that workspace's real
  // pigeonholes (T7, 2026-12-09), so one sweep serves every workspace.
  const result = await answerUnsortedEverywhere(getDb(), (organizationId) =>
    amiModel(getDb(), organizationId),
  );
  // The dispatch half (DB-3): catch up sends a quiet day left pending.
  const dispatched = await dispatchDueDrafts(getDb(), amiLiveConnectorsForOrganization);
  return Response.json({ ...result, dispatched });
}
