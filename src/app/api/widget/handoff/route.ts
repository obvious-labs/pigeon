/**
 * "Talk to a person" (C-8): the widget page moves its chat to Needs a
 * human here. The visitor keeps polling /api/widget/messages on the same
 * thread; a person's reply arrives in it. With no conversationId (the
 * visitor chose a person before writing anything), the thread opens in
 * Needs a human instead.
 */
import { VisitorChatNotFoundError, handVisitorToPerson } from '@/core/conversations/visitor';
import { getDb } from '@/db';
import { authorizeWidgetKey, NO_STORE, parseWidgetBody } from '../shared';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  const auth = await authorizeWidgetKey(request);
  if ('error' in auth) return auth.error;

  const body = parseWidgetBody('handoff', await request.json().catch(() => null));
  if (!body || body.kind !== 'handoff') {
    return Response.json({ error: 'bad body' }, { status: 400, headers: NO_STORE });
  }

  try {
    const state = await handVisitorToPerson(getDb(), {
      organizationId: auth.organizationId,
      conversationId: body.conversationId,
      visitorToken: body.visitorToken,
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
