import { getDb } from '@/db';
import { pingDatabase } from '@/core/health';

export const dynamic = 'force-dynamic';

/**
 * The public site's health check (work order OD-1 rev 5): the database answers
 * or it does not. The 503 body stays plain so a checker can read the status
 * code alone; the details live in the server logs, not the response.
 */
const NO_STORE = { 'cache-control': 'no-store' };

export async function GET() {
  try {
    await pingDatabase(getDb());
    return Response.json({ status: 'ok' }, { headers: NO_STORE });
  } catch (error) {
    console.error('Health check: the database did not answer.', error);
    return Response.json({ status: 'unavailable' }, { status: 503, headers: NO_STORE });
  }
}
