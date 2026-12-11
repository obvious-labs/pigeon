/**
 * The export link's route (issue #332): GET /api/export/<token> verifies the
 * HMAC-signed token, rebuilds the export from the rows at fetch time, and
 * streams it as a download. No file is stored anywhere; a token past its
 * expiry is refused and the link goes dead.
 */
import { getDb } from '@/db';
import { verifyExportToken, buildWorkspaceExport } from '@/core/workspace/export';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> },
): Promise<Response> {
  const { token } = await params;
  const verdict = verifyExportToken(token, new Date());
  if (!verdict.ok) {
    // The two refusals share one public face: the link is dead either way,
    // and a forged token learns nothing about why.
    return new Response(
      'This export link is no longer valid. Ask a workspace owner for a new export.',
      {
        status: 403,
        headers: { 'Content-Type': 'text/plain' },
      },
    );
  }

  const db = getDb();
  const data = await buildWorkspaceExport(db, verdict.organizationId);
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="pigeon-${data.workspace.slug}-export.json"`,
      'Cache-Control': 'no-store',
    },
  });
}
