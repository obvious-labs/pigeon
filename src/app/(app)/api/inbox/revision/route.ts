/**
 * GET /api/inbox/revision — the workspace's cheap change token (W-20).
 * Clients poll this every few seconds; a moved token means refetch. The
 * token is workspace-scoped through the signed-in session. Signed-out
 * callers — a session that expired while a tab sat open — get 401 JSON,
 * never a redirect: the poller parses JSON only, and an HTML sign-in page
 * here was the source of its console noise (T5 anomaly b).
 */
import { readAuthSession } from '@/auth/session';
import { getWorkspaceRevision } from '@/core/conversations/revision';
import { resolveWorkspaceId } from '@/core/workspace';
import { getDb } from '@/db';

export async function GET() {
  const session = await readAuthSession();
  if (!session) {
    return Response.json({ error: 'signed_out' }, { status: 401 });
  }
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, session.user.id);
  const revision = await getWorkspaceRevision(db, organizationId);
  return Response.json(revision);
}
