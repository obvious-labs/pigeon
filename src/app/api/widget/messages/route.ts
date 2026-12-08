/**
 * The visitor chat API (C-6, C-7, C-10): the widget page sends a message
 * and polls the thread here. The key and origin gate everything (C-10);
 * the visitor token in the body owns the thread.
 */
import {
  VisitorChatNotFoundError,
  readVisitorChat,
  sendVisitorMessage,
} from '@/core/conversations/visitor';
import { getDb } from '@/db';
import { authorizeWidgetKey, NO_STORE } from '../shared';

export const dynamic = 'force-dynamic';

interface MessageBody {
  visitorToken?: unknown;
  text?: unknown;
}

export async function POST(request: Request): Promise<Response> {
  const auth = await authorizeWidgetKey(request);
  if ('error' in auth) return auth.error;

  let body: MessageBody;
  try {
    body = (await request.json()) as MessageBody;
  } catch {
    return Response.json({ error: 'bad body' }, { status: 400, headers: NO_STORE });
  }
  const visitorToken = typeof body.visitorToken === 'string' ? body.visitorToken : '';
  const text = typeof body.text === 'string' ? body.text.slice(0, 2000) : '';
  if (!visitorToken || !text.trim()) {
    return Response.json({ error: 'bad body' }, { status: 400, headers: NO_STORE });
  }

  try {
    const state = await sendVisitorMessage(getDb(), undefined, {
      organizationId: auth.organizationId,
      visitorToken,
      text,
    });
    return Response.json(state, { headers: NO_STORE });
  } catch (error) {
    console.error('widget message send failed.', error);
    return Response.json({ error: 'unavailable' }, { status: 503, headers: NO_STORE });
  }
}

export async function GET(request: Request): Promise<Response> {
  const auth = await authorizeWidgetKey(request);
  if ('error' in auth) return auth.error;

  const conversationId = new URL(request.url).searchParams.get('conversationId') ?? '';
  const visitorToken = new URL(request.url).searchParams.get('visitorToken') ?? '';
  if (!conversationId || !visitorToken) {
    return Response.json({ error: 'bad request' }, { status: 400, headers: NO_STORE });
  }

  try {
    const state = await readVisitorChat(getDb(), auth.organizationId, conversationId, visitorToken);
    return Response.json(state, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof VisitorChatNotFoundError) {
      return Response.json({ error: 'not found' }, { status: 404, headers: NO_STORE });
    }
    console.error('widget poll failed.', error);
    return Response.json({ error: 'unavailable' }, { status: 503, headers: NO_STORE });
  }
}
