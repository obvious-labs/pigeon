/**
 * The trial-ending reminder (W-71, decision 0007): Vercel cron runs it
 * daily at 12:00 UTC and the state machine decides which workspaces are
 * three days out; a checker runs it on demand with the environment's
 * CRON_SECRET (the recipe lives in docs/BUILD-NOTES.md).
 */
import { sendTrialReminders } from '@/core/billing/schedules';
import { getDb } from '@/db/index';
import { getEnv } from '@/env';
import { cronGuard } from '../authorize';

export async function GET(request: Request): Promise<Response> {
  const denied = cronGuard(request);
  if (denied) return denied;
  const result = await sendTrialReminders(getDb(), { appUrl: getEnv().appUrl });
  return Response.json(result);
}
