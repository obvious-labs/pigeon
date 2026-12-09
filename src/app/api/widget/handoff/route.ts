/**
 * "Talk to a person" (C-8): the widget page moves its chat to Needs a
 * human here. The visitor keeps polling /api/widget/messages on the same
 * thread; a person's reply arrives in it. With no conversationId (the
 * visitor chose a person before writing anything), the thread opens in
 * Needs a human instead.
 */
import { VisitorChatNotFoundError, handVisitorToPerson } from '@/core/conversations/visitor';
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
    const state = await handVisitorToPerson(getDb(), {
      organizationId: auth.organizationId,
      conversationId,
      visitorToken,
    });
    return Response.json(state, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof VisitorChatNotFoundError) {
      return Response.json({ error: 'not found' }, { status: 404, headers: NO_STORE });
    }
    console.error('widget handoff failed.', error);
    return Response.json({ error: 'unavailable' }, { status: 503, headers: NO_STORE });
  }
}
