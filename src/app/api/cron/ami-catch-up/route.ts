/**
 * The catch-up sweep (W-33): when Ami's model was down, intake still filed
 * every message, leaving conversations unsorted ("Needs you"). Vercel cron
 * runs this every minute, so once the model is back the pipeline re-runs
 * over every workspace with unsorted conversations — sorted, and drafted
 * per the hole's autonomy — without waiting for a person to touch them.
 * A checker runs it on demand with the environment's CRON_SECRET as a
 * bearer token (decision 0007: every schedule has an off-production
 * on-demand trigger; the guard is `../authorize`).
 */
import { answerUnsortedEverywhere } from '@/core/ami/answer';
import { amiModel } from '@/core/ami/connectors';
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
  return Response.json(result);
}
