/**
 * The monthly conversation-count reset (W-67, decision 0007): Vercel cron
 * runs it at 00:00 UTC on the 1st; a checker runs it on demand with the
 * environment's CRON_SECRET (the recipe lives in docs/BUILD-NOTES.md).
 */
import { resetMonthlyConversations } from '@/core/billing/schedules';
import { getDb } from '@/db/index';
import { cronGuard } from '../authorize';

export async function GET(request: Request): Promise<Response> {
  const denied = cronGuard(request);
  if (denied) return denied;
  return Response.json(await resetMonthlyConversations(getDb()));
}
