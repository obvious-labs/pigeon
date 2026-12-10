/**
 * The visitor chat API (C-6, C-7, C-10): the widget page sends a message
 * and polls the thread here. The key and origin gate everything (C-10);
 * the visitor token in the body owns the thread.
 */
import { after } from 'next/server';
import { VisitorChatNotFoundError, sendVisitorMessage } from '@/core/conversations/visitor';
import { getDb } from '@/db';
import { readWidgetChatState } from '@/core/conversations/widget-phase';
import { runIntakeKicks, runSendKick } from '@/core/jobs/kicks';
import { authorizeWidgetKey, NO_STORE, parseWidgetBody } from '../shared';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  const auth = await authorizeWidgetKey(request);
  if ('error' in auth) return auth.error;

  const body = parseWidgetBody('messages', await request.json().catch(() => null));
  if (!body || body.kind !== 'messages') {
    return Response.json({ error: 'bad body' }, { status: 400, headers: NO_STORE });
  }

  try {
    const state = await sendVisitorMessage(getDb(), undefined, {
      organizationId: auth.organizationId,
      visitorToken: body.visitorToken,
      text: body.text,
    });
    // The intake kick (DB-3): the visitor's message is an intake request,
    // so the send sweeps and the flock landing check ride it through
    // after() — the widget's answer is never held up by them, and the
    // daily catch-up cron covers a day with no visitors.
    after(() => runIntakeKicks(getDb()));
    // W-1: the send's answer carries the phase rule too — Ami's own
    // handoff (the holding line) must return person, so the widget polls.
    return Response.json(
      await readWidgetChatState(
        getDb(),
        auth.organizationId,
        state.conversationId,
        body.visitorToken,
      ),
      { headers: NO_STORE },
    );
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
    // W-1: the poll answers the phase rule — person whenever a person owes
    // the thread a reply, so the widget keeps polling and the reply lands.
    const state = await readWidgetChatState(
      getDb(),
      auth.organizationId,
      conversationId,
      visitorToken,
    );
    // D3: the visitor-side beat. A person's composer reply holds through
    // the undo window as a pending send — no message row exists for the
    // poll to read until a dispatch sweep writes it, and the composer's
    // own send gives the pipeline no beat (only the visitor's message
    // here, an approval click, or a connector action do). Each open
    // widget's poll sweeps the due sends through after(), so a due person
    // reply lands within one undo window plus one poll cycle instead of
    // waiting for an unrelated request or the daily catch-up.
    after(() => runSendKick(getDb()));
    return Response.json(state, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof VisitorChatNotFoundError) {
      return Response.json({ error: 'not found' }, { status: 404, headers: NO_STORE });
    }
    console.error('widget poll failed.', error);
    return Response.json({ error: 'unavailable' }, { status: 503, headers: NO_STORE });
  }
}
