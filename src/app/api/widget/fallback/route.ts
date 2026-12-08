/**
 * C-9's send: the widget page fires this from pagehide, when the visitor
 * with an address on file closes the page after a person's unseen reply.
 * A beacon keeps firing after the page is gone; the domain's activity-log
 * guard keeps a twice-fired pagehide from sending twice.
 */
import { VisitorChatNotFoundError, emailFallbackIfClosed } from '@/core/conversations/visitor';
import { getDb } from '@/db';
import { authorizeWidgetKey, NO_STORE } from '../shared';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  const auth = await authorizeWidgetKey(request);
  if ('error' in auth) return auth.error;

  let body: { visitorToken?: unknown; conversationId?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: 'bad body' }, { status: 400, headers: NO_STORE });
  }
  const visitorToken = typeof body.visitorToken === 'string' ? body.visitorToken : '';
  const conversationId = typeof body.conversationId === 'string' ? body.conversationId : '';
  if (!visitorToken || !conversationId) {
    return Response.json({ error: 'bad body' }, { status: 400, headers: NO_STORE });
  }

  try {
    const outcome = await emailFallbackIfClosed(getDb(), undefined, {
      organizationId: auth.organizationId,
      conversationId,
      visitorToken,
    });
    return Response.json(outcome, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof VisitorChatNotFoundError) {
      return Response.json({ error: 'not found' }, { status: 404, headers: NO_STORE });
    }
    console.error('widget email fallback failed.', error);
    return Response.json({ error: 'unavailable' }, { status: 503, headers: NO_STORE });
  }
}
