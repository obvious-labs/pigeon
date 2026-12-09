/**
 * GET /api/inbox/find — Find for the signed-in workspace (W-19). Every
 * query is scoped to the signed-in workspace, so a workspace's words never
 * surface another workspace's conversations. Signed-out callers get 401.
 */
import { requireWorkspaceContextForApi } from '@/auth/workspace';
import { findInWorkspace } from '@/core/find/find';
import { getInboxSidebar } from '@/core/conversations/queue';

export async function GET(request: Request) {
  const outcome = await requireWorkspaceContextForApi();
  if (!outcome.ok) return outcome.response;
  const { db, organizationId } = outcome.context;
  const query = new URL(request.url).searchParams.get('q') ?? '';
  const [results, sidebar] = await Promise.all([
    findInWorkspace(db, organizationId, query),
    getInboxSidebar(db, organizationId),
  ]);
  // Queue rows carry a pigeonhole id; the sidebar's hole list turns that
  // into the queue address each result links to.
  const holesById = new Map(sidebar.pigeonholes.map((hole) => [hole.id, hole]));
  return Response.json({
    conversations: results.conversations.map((row) => ({
      href: `/inbox/${holesById.get(row.pigeonholeId)?.nameKey ?? 'all'}/${row.id}`,
      subject: row.subject,
      name: row.customerName,
    })),
    pigeonholes: results.pigeonholes.map((hole) => ({
      href: `/inbox/${hole.nameKey}`,
      name: hole.name,
    })),
  });
}
