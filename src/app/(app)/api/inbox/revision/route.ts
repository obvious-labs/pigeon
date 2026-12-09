/**
 * GET /api/inbox/revision — the workspace's cheap change token (W-20).
 * Clients poll this every few seconds; a moved token means refetch. The
 * token is workspace-scoped through the signed-in session. Signed-out
 * callers — a session that expired while a tab sat open — get 401 JSON,
 * never a redirect: the poller parses JSON only, and an HTML sign-in page
 * here was the source of its console noise (T5 anomaly b).
 */
import { requireWorkspaceContextForApi } from '@/auth/workspace';
import { getWorkspaceRevision } from '@/core/conversations/revision';

export async function GET() {
  const outcome = await requireWorkspaceContextForApi();
  if (!outcome.ok) return outcome.response;
  const { db, organizationId } = outcome.context;
  const revision = await getWorkspaceRevision(db, organizationId);
  return Response.json(revision);
}
