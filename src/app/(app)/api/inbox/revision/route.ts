/**
 * GET /api/inbox/revision — the workspace's cheap change token (W-20).
 * Clients poll this every few seconds; a moved token means refetch. The
 * token is workspace-scoped through the signed-in session. Signed-out
 * callers get a redirect to sign-in, which the poller reads as "no data".
 */
import { requireAuthSession } from '@/auth/session';
import { getWorkspaceRevision } from '@/core/conversations/revision';
import { resolveWorkspaceId } from '@/core/workspace';
import { getDb } from '@/db';

export async function GET() {
  const session = await requireAuthSession();
  const db = getDb();
  const organizationId = await resolveWorkspaceId(db, session.user.id);
  const revision = await getWorkspaceRevision(db, organizationId);
  return Response.json(revision);
}
