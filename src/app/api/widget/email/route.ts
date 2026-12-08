/**
 * C-9's email capture: the widget page posts the address the visitor left
 * here. The send itself runs from /widget on pagehide, because the
 * visitor's own page cannot be trusted to deliver it after it closes.
 */
import { attachVisitorEmail } from '@/core/conversations/visitor';
import { getDb } from '@/db';
import { authorizeWidgetKey, NO_STORE } from '../shared';

export const dynamic = 'force-dynamic';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request): Promise<Response> {
  const auth = await authorizeWidgetKey(request);
  if ('error' in auth) return auth.error;

  let body: { visitorToken?: unknown; conversationId?: unknown; email?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: 'bad body' }, { status: 400, headers: NO_STORE });
  }
  const visitorToken = typeof body.visitorToken === 'string' ? body.visitorToken : '';
  const conversationId = typeof body.conversationId === 'string' ? body.conversationId : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  if (!visitorToken || !conversationId || !EMAIL_PATTERN.test(email)) {
    return Response.json({ error: 'bad body' }, { status: 400, headers: NO_STORE });
  }

  try {
    await attachVisitorEmail(getDb(), {
      organizationId: auth.organizationId,
      conversationId,
      visitorToken,
      email,
    });
    return Response.json({ ok: true }, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof Error && error.name === 'VisitorChatNotFoundError') {
      return Response.json({ error: 'not found' }, { status: 404, headers: NO_STORE });
    }
    console.error('widget email attach failed.', error);
    return Response.json({ error: 'unavailable' }, { status: 503, headers: NO_STORE });
  }
}
