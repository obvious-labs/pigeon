'use client';

/**
 * The visitor-facing chat (C-6, C-7, C-8, C-9): the states of the customer
 * prototype's chat-widget screens, driven by the widget API. Copy is
 * exact words "Ami" and "A person is one tap away." (the tagline's workspace
 * name rides on the connector's organization), the
 * three starters, "Talk to a person", "Thanks, that works".
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';

import { ChatWidgetFrame } from '@design/patterns/chat-widget/ChatWidgetFrame';
import { buttonClass } from '@design/components/Button';
import { Toast } from '@design/components/Toast';
import type { VisitorRefusal } from '@/core/conversations/visitor';
import { postCloseToHost } from './close-chat';
import { WIDGET_STARTERS } from '@/core/conversations/widget-starters';
import { ACTION_FAILED } from '@/core/shared/error-words';
import { runActionValue } from '@/core/shared/run-action';

/** A chat message as the widget page receives it from the API. */
interface ChatMessage {
  id: string;
  role: 'visitor' | 'ami' | 'person';
  body: string;
  createdAt: string;
  /** The sender's first name on a person reply; undefined otherwise. */
  senderName?: string;
}

/** What /api/widget/messages answers with. */
interface ChatState {
  conversationId: string;
  phase: 'ami' | 'person';
  personName?: string;
  /** Whether the conversation's sent reply carried the approved refund. */
  personReplyRefunded: boolean;
  messages: ChatMessage[];
}

export interface WidgetChatProps {
  authorization: { allowed: true } | { allowed: false; reason: VisitorRefusal };
  widgetKey: string;
  /**
   * The widget key's workspace display name, for the header tagline. The
   * page reads it from the connector's organization (the Bird Seed demo
   * workspace's own widget keeps its name here); it defaults to the demo
   * name only when the caller cannot supply one.
   */
  organizationName?: string;
}

const STARTERS = WIDGET_STARTERS;

/**
 * The tagline from the prototype's dark header: the workspace's name, then
 * the fixed promise (Q-10: the words after the name are copy — keep them,
 * and the curly apostrophe, exact). The name follows the widget key's
 * connector organization, so the Trypigeon widget never greets a visitor
 * with another workspace's name (checker finding B, art_96mJ47sc).
 */
export function widgetTagline(organizationName: string): string {
  return `${organizationName}’s AI agent. A person is one tap away.`;
}

/**
 * The section's accessible name: "Chat with {workspace}". It follows the
 * widget key's connector organization like the tagline, so the a11y tree
 * never names another workspace than the one on screen (the frame's
 * prototype default is Bird Seed only because that prototype was cut
 * there).
 */
export function widgetLabel(organizationName: string): string {
  return `Chat with ${organizationName}`;
}
/** The offer under an answer at Send (C-7). */
const THANKS_COPY = 'Thanks, that works';
const TALK_COPY = 'Talk to a person';
/** The note under a handed-off chat (C-8). */
const WAITING_NOTE = 'A person will answer here.';
/** Ask the visitor for an address so C-9's email can reach them. */
const EMAIL_PROMPT = 'If you leave your email, the answer can reach you after you close this page.';
/**
 * After a person replied, the waiting note goes (their answer is above) and
 * the email box keeps its honest purpose (retest defect 4): the reply can
 * also reach the visitor by email.
 */
const POST_REPLY_EMAIL_PROMPT =
  'If you leave your email, the next reply can also reach you by email.';

/** The note while a person owes the reply; gone once their reply is the last word. */
export function waitingNote(personRepliedLast: boolean): string | null {
  return personRepliedLast ? null : WAITING_NOTE;
}

/** The email box's words: after a person's reply, the reply can also reach them by email. */
export function emailPrompt(personRepliedLast: boolean): string {
  return personRepliedLast ? POST_REPLY_EMAIL_PROMPT : EMAIL_PROMPT;
}

/**
 * The name on a person's bubble (the 11:20 PM retest, defect a): a person's
 * words carry their own first name, so the header's "Ami" never claims
 * them. The reply's own sender wins — the hole owner is the fallback for a
 * thread whose replies predate an owner change — and an unknown sender
 * falls back to the thread's person name, then to no name (a named
 * "Ami"-style label would repeat the defect). Pure and exported for test.
 */
export function personBubbleName(
  role: 'visitor' | 'ami' | 'person',
  senderName: string | undefined,
  threadPersonName: string | undefined,
): string | undefined {
  if (role !== 'person') return undefined;
  return senderName ?? threadPersonName;
}
const EMAIL_PLACEHOLDER = 'you@company.example';
const EMAIL_SAVE = 'Save my email';

/**
 * The reply toast (the checker's row H): when a person's reply arrives, a
 * toast says so — the refund words only when the reply actually carried the
 * refund the person approved (W-39's honesty rule at the widget), the
 * neutral line otherwise. The email-save confirmation is a separate,
 * standing line; this toast is transient.
 */
const REPLY_TOAST_COPY = 'Sent';
const REPLY_TOAST_REFUND_COPY = 'Sent, and the refund is on its way';

/** The toast words for a person reply's arrival (W-39's rule at the widget). */
export function replyToastCopy(personReplyRefunded: boolean): string {
  return personReplyRefunded ? REPLY_TOAST_REFUND_COPY : REPLY_TOAST_COPY;
}

/**
 * The refusal screens, word for word from customer.html (C-10): a request
 * without the connector's key is a chat that is not set up; a request from
 * a site the team has not allowed tells the visitor to reach the team
 * another way.
 */
const REFUSALS: Record<VisitorRefusal, { title: string; body: string }> = {
  not_set_up: {
    title: 'This chat is not set up',
    body: 'The site’s chat cannot start right now. Try again later.',
  },
  not_allowed: {
    title: 'Chat is not available on this site',
    body: 'Contact the team another way.',
  },
};

/**
 * The visitor token names the thread; it lives in sessionStorage beside the
 * conversation id it opened (W-1, W-5), so a reload or a navigation
 * restores the same thread instead of the empty start screen.
 */
const VISITOR_TOKEN_KEY = 'pigeon-visitor-token';
const CONVERSATION_ID_KEY = 'pigeon-conversation-id';

function visitorToken(): string {
  let token = sessionStorage.getItem(VISITOR_TOKEN_KEY);
  if (!token) {
    token = crypto.randomUUID();
    sessionStorage.setItem(VISITOR_TOKEN_KEY, token);
  }
  return token;
}

/** The conversation id the visitor's last send or handoff opened, if any. */
function rememberedConversationId(): string | undefined {
  return sessionStorage.getItem(CONVERSATION_ID_KEY) ?? undefined;
}

function rememberConversationId(id: string): void {
  sessionStorage.setItem(CONVERSATION_ID_KEY, id);
}

/**
 * The id of the person reply the thread already shows, seeded from a
 * restored thread (retest defect 5): the seen-reply ref used to start empty
 * on a reload, so the poll re-fired the transient 'Sent' toast for a reply
 * the visitor had already seen.
 */
function seedLastPersonReplyId(
  messages: ChatMessage[],
  seenReply: { current: string | undefined },
): void {
  const lastPerson = messages.findLast((message) => message.role === 'person');
  if (lastPerson) {
    seenReply.current = lastPerson.id;
  }
}

export function WidgetChat({
  authorization,
  widgetKey,
  organizationName = 'Bird Seed',
}: WidgetChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [phase, setPhase] = useState<'empty' | 'restoring' | 'sending' | 'ami' | 'person'>('empty');
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [personName, setPersonName] = useState<string | undefined>(undefined);
  const [emailSaved, setEmailSaved] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  // woc_er5: a send or handoff that threw shows the one shared sentence
  // beside the composer, not a fake Ami bubble in the trail.
  const [actionFailed, setActionFailed] = useState(false);
  const lastPersonReplyRef = useRef<string | undefined>(undefined);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // The embed script's launcher listens for this and returns; standing alone
  // (never embedded), the chat has no parent to tell.
  const closeChat = () => {
    postCloseToHost();
  };

  const api = (path: string) => `/api/widget/${path}?key=${encodeURIComponent(widgetKey)}`;

  // While a person holds the thread, poll so their reply arrives in the
  // same chat (C-8). The chain reschedules every 4 seconds for as long as
  // the person phase lasts — keying it on messages.length would stop after
  // one empty poll, and a person's reply can land minutes after the
  // handoff, when no message has changed in between.
  useEffect(() => {
    if (phase !== 'person' || !conversationId) return;
    let timer: ReturnType<typeof setTimeout>;
    let alive = true;
    const poll = async () => {
      try {
        const response = await fetch(
          `${api('messages')}&conversationId=${encodeURIComponent(conversationId)}&visitorToken=${encodeURIComponent(visitorToken())}`,
        );
        if (response.ok) {
          const state = (await response.json()) as ChatState;
          setMessages(state.messages);
          // The phase rides the poll: if the thread's handoff state moves
          // (a person takes over, or Ami resumes holding it), the widget
          // follows instead of pinning the phase it started with.
          setPhase(state.phase);
          setPersonName(state.personName);
          // The reply toast fires when a person's reply arrives — once per
          // reply, keyed on the message id, never on the visitor's own
          // sends (their response's last bubble is their own words).
          const last = state.messages.at(-1);
          if (last && last.role === 'person' && last.id !== lastPersonReplyRef.current) {
            lastPersonReplyRef.current = last.id;
            setToast(replyToastCopy(state.personReplyRefunded));
            clearTimeout(toastTimer.current);
            toastTimer.current = setTimeout(() => setToast(null), 4000);
          }
        }
      } catch {
        // The next poll catches it; a missed poll is not an error to show.
      }
      if (alive) timer = setTimeout(poll, 4000);
    };
    // D3: the first tick is now — a reply written while the visitor's
    // send was in flight renders this cycle, not one interval later.
    void poll();
    return () => {
      alive = false;
      clearTimeout(timer);
      clearTimeout(toastTimer.current);
    };
  }, [phase, conversationId]);

  // The thread survives a reload or a navigation (W-1, W-5): the visitor
  // token already lived in sessionStorage, but the conversation id rode
  // only in React state, so reopening showed the empty start screen while
  // the team still saw an open thread. The id now rides beside the token;
  // a thread the token does not own (deleted, or another site's) is
  // forgotten and the chat starts fresh.
  useEffect(() => {
    if (!authorization.allowed) return;
    const saved = rememberedConversationId();
    if (!saved) return;
    let alive = true;
    setPhase('restoring');
    void (async () => {
      try {
        const response = await fetch(
          `${api('messages')}&conversationId=${encodeURIComponent(saved)}&visitorToken=${encodeURIComponent(visitorToken())}`,
        );
        if (!response.ok) throw new Error(String(response.status));
        const state = (await response.json()) as ChatState;
        if (!alive) return;
        setMessages(state.messages);
        // The toast is transient (retest defect 5): a restored thread
        // already shows its person replies, so the seen-reply ref starts
        // seeded and the first poll never re-toasts them.
        seedLastPersonReplyId(state.messages, lastPersonReplyRef);
        setConversationId(state.conversationId);
        setPersonName(state.personName);
        setPhase(state.phase);
      } catch {
        if (!alive) return;
        sessionStorage.removeItem(CONVERSATION_ID_KEY);
        setPhase('empty');
      }
    })();
    return () => {
      alive = false;
    };
    // The restore runs once per mount; the widget key is fixed for the page.
  }, []);

  // C-9: the visitor closed the page with an address on file after a
  // person's reply went unseen. A keepalive beacon survives the unload;
  // the domain's activity-log guard keeps a twice-fired pagehide from
  // sending twice.
  useEffect(() => {
    const fire = () => {
      if (!conversationId || !emailSaved) return;
      void fetch(api('fallback'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({ visitorToken: visitorToken(), conversationId }),
      });
    };
    window.addEventListener('pagehide', fire);
    return () => {
      window.removeEventListener('pagehide', fire);
      fire();
    };
  }, [conversationId, emailSaved]);

  if (!authorization.allowed) {
    // The record is total over VisitorRefusal; the fallback only satisfies
    // the indexed-access check.
    const refusal = REFUSALS[authorization.reason] ?? REFUSALS.not_set_up;
    return (
      <section className="pg-widget pg-widget-fill" aria-label="Chat not available">
        <div className="pg-widget-hd">
          {/* Same Close as the chat's own header (ChatWidgetFrame), so a
          refused visitor can dismiss the panel: the host launcher hides
          itself while the panel is open (public/widget.js contract), and
          customer.html's C-10 states draw no close affordance — a
          build-owner-directed divergence (todo_zapZGUtF follow-up). */}
          <button
            type="button"
            className="pg-widget-close"
            aria-label="Close chat"
            onClick={closeChat}
          >
            ×
          </button>
          <b>Ami</b>
        </div>
        <div className="pg-widget-body">
          <div className="pg-widget-empty">
            <b className="pg-widget-empty-title">{refusal.title}</b>
            <span className="pg-widget-empty-line">{refusal.body}</span>
          </div>
        </div>
      </section>
    );
  }

  const readBody = async (response: Response): Promise<ChatState> => {
    if (!response.ok) throw new Error(String(response.status));
    return (await response.json()) as ChatState;
  };

  const send = async (text: string) => {
    if (!text.trim() || phase === 'sending' || phase === 'restoring') return;
    setPhase('sending');
    const optimistic: ChatMessage = {
      id: `local-${Date.now()}`,
      role: 'visitor',
      body: text,
      createdAt: new Date().toISOString(),
    };
    setMessages((current) => [...current, optimistic]);
    // woc_er5: the shared runner turns an unexpected throw into the one
    // beside-the-composer sentence — the visitor's words stay in the
    // trail, and no fake Ami bubble carries the failure.
    const result = await runActionValue(async () =>
      readBody(
        await fetch(api('messages'), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ visitorToken: visitorToken(), text }),
        }),
      ),
    );
    if (result.ok) {
      const state = result.data;
      setMessages(state.messages);
      setConversationId(state.conversationId);
      rememberConversationId(state.conversationId);
      setPersonName(state.personName);
      setPhase(state.phase);
      setActionFailed(false);
    } else {
      setActionFailed(true);
      setPhase('empty');
    }
  };

  const handToPerson = async () => {
    if (phase === 'sending' || phase === 'restoring') return;
    // No conversationId yet (the open-empty state) is fine: the handoff
    // opens the thread in Needs a human — "Choose Talk to a person at any
    // time" (customer.html).
    setPhase('sending');
    // woc_er5: the same shared runner and the same beside-the-composer
    // sentence as the send — the handoff's failure is not a fake Ami
    // bubble either.
    const result = await runActionValue(async () =>
      readBody(
        await fetch(api('handoff'), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ visitorToken: visitorToken(), conversationId }),
        }),
      ),
    );
    if (result.ok) {
      const state = result.data;
      setMessages(state.messages);
      setConversationId(state.conversationId);
      rememberConversationId(state.conversationId);
      setPersonName(state.personName);
      setPhase('person');
      setActionFailed(false);
    } else {
      setActionFailed(true);
      setPhase('ami');
    }
  };

  const saveEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const field = event.currentTarget.elements.namedItem('email');
    if (!(field instanceof HTMLInputElement) || !conversationId) return;
    const address = field.value.trim();
    if (!address) return;
    const response = await fetch(api('email'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ visitorToken: visitorToken(), conversationId, email: address }),
    });
    if (response.ok) {
      setEmailSaved(true);
    }
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // The frame's composer is its only textarea; it carries no name.
    const field = event.currentTarget.querySelector('textarea');
    if (field) {
      void send(field.value);
      event.currentTarget.reset();
    }
  };

  const bubbles = messages.map((message) => {
    // The person's own first name rides their bubble (retest defect a): the
    // header keeps the prototype's "Ami" words, so the name on the bubble
    // is what keeps a person's words from reading as Ami's.
    const name = personBubbleName(message.role, message.senderName, personName);
    return (
      <p
        key={message.id}
        className={
          message.role === 'visitor'
            ? 'pg-widget-me'
            : message.role === 'person'
              ? 'pg-widget-person'
              : 'pg-widget-ami'
        }
      >
        {name ? <b className="pg-widget-person-name">{name}</b> : null}
        {message.body}
      </p>
    );
  });

  const lastIsAmiAnswer =
    bubbles.at(-1)?.key?.startsWith('err') === false && messages.at(-1)?.role === 'ami';
  // After a person's reply the waiting note goes and the email box's words
  // change (retest defect 4): the visitor reads the person's answer, not a
  // promise of one.
  const personRepliedLast = messages.at(-1)?.role === 'person';

  return (
    <ChatWidgetFrame
      onClose={closeChat}
      title="Ami"
      tagline={widgetTagline(organizationName)}
      label={widgetLabel(organizationName)}
      onSubmit={onSubmit}
      actions={
        phase === 'person' ? (
          waitingNote(personRepliedLast) ? (
            <span className="pg-widget-note">{waitingNote(personRepliedLast)}</span>
          ) : null
        ) : (
          <>
            {actionFailed ? (
              <span className="pg-widget-note" role="alert" data-testid="widget-action-failed">
                <b>{ACTION_FAILED.title}</b> {ACTION_FAILED.words}
              </span>
            ) : null}
            {lastIsAmiAnswer ? (
              <button
                className={buttonClass('secondary', 'sm')}
                type="button"
                onClick={() => void send(THANKS_COPY)}
              >
                {THANKS_COPY}
              </button>
            ) : null}
            <button
              className={buttonClass('secondary', 'sm')}
              type="button"
              onClick={() => void handToPerson()}
              disabled={phase === 'sending' || phase === 'restoring'}
            >
              {TALK_COPY}
            </button>
            {conversationId && emailSaved ? (
              <span className="pg-widget-note">Saved. The answer reaches you by email.</span>
            ) : null}
          </>
        )
      }
      panel={
        phase === 'person' && conversationId && !emailSaved ? (
          <form
            className="pg-widget-form pg-widget-form--panel"
            onSubmit={(event) => void saveEmail(event)}
          >
            <span className="pg-widget-note">{emailPrompt(personRepliedLast)}</span>
            <input
              name="email"
              type="email"
              className="pg-input"
              placeholder={EMAIL_PLACEHOLDER}
              aria-label="Your email address"
            />
            <button className={buttonClass('secondary', 'sm')} type="submit">
              {EMAIL_SAVE}
            </button>
          </form>
        ) : null
      }
      toast={toast ? <Toast>{toast}</Toast> : null}
    >
      <div className="pg-widget-log">
        {bubbles.length === 0 ? (
          // Restoring shows neither the start screen nor a bubble yet — the
          // thread's own trail is a fetch away, and flashing the empty
          // start screen would invite a duplicate send.
          phase === 'restoring' ? null : (
            <div className="pg-widget-empty">
              <b className="pg-widget-empty-title">Ask a question</b>
              <span className="pg-widget-empty-line">
                Ami answers first. Choose Talk to a person at any time.
              </span>
              <div className="pg-widget-starters">
                {STARTERS.map((starter) => (
                  <button
                    key={starter}
                    className={buttonClass('secondary', 'sm')}
                    type="button"
                    onClick={() => void send(starter)}
                  >
                    {starter}
                  </button>
                ))}
              </div>
            </div>
          )
        ) : (
          bubbles
        )}
        {phase === 'sending' ? <p className="pg-widget-ami">Ami is writing</p> : null}
      </div>
    </ChatWidgetFrame>
  );
}
