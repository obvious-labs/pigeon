'use client';

/**
 * The conversation screen (W-16, W-17): the queue column beside the open
 * thread and the customer details. W-16 asks for the thread, the customer
 * facts and the sort note; snooze, done and move come from
 * ConversationTools. Ami's answer work (draft, evidence, approve, undo,
 * take-over, failure, low-confidence, pause) renders under the thread
 * from AnswerArea (T4).
 */
import { Avatar } from '../../../design/system/components/Avatar';
import { Chip } from '../../../design/system/components/Chip';
import { ThreadMessage } from '../../../design/system/patterns/inbox/thread-message/ThreadMessage';
import { reopenConversationAction } from './actions';
import type { QueueScreenProps } from './QueueScreen';
import type { ConversationToolsProps } from './ConversationTools';
import type { AnswerAreaProps } from './AnswerArea';
import { AnswerArea } from './AnswerArea';
import { QueueScreen } from './QueueScreen';
import { ConversationTools } from './ConversationTools';
import { initialsOf } from './view';
import type { ThreadMessageView } from './view';
// The snoozed and done notices are pg-card pg-plain-notice divs (the
// prototype's markup); nothing else on this route imports Card, so the
// card styles come along here — before inbox.css, so the .pg-plain-notice
// rules win the cascade as they do in the prototype's answer.css.
import '../../../design/system/components/card.css';
import './inbox.css';

/** A notice card under the thread (the prototype's pg-plain-notice). */
interface PlainNotice {
  title: string;
  words: string;
}

interface ConversationScreenData {
  subject: string;
  holeName: string;
  sortNote: string | null;
  /** The assignee's name, for the "Assigned to ..." header chip. */
  assigneeName: string | null;
  /** "Promised a reply today", while Ami's holding reply stands. */
  promisedChip: string | null;
  messages: ThreadMessageView[];
  isDone: boolean;
  /** The answer-work area under the thread (W-22..W-28, W-31). */
  answer: AnswerAreaProps;
  /** The snoozed conversation's notice (#inbox-snoozed). */
  snoozedNotice: PlainNotice | null;
  /** The done conversation's notice, with Reopen (#inbox-done-reopen). */
  doneNotice: PlainNotice | null;
}

interface ConversationDetailsData {
  name: string;
  email: string | null;
  facts: { label: string; value: string }[];
}

export interface ConversationScreenProps {
  backHref: string;
  queue: QueueScreenProps;
  conversation: ConversationScreenData;
  tools: Omit<ConversationToolsProps, 'isDone'>;
  details: ConversationDetailsData;
}

export function ConversationScreen({
  backHref,
  queue,
  conversation,
  tools,
  details,
}: ConversationScreenProps) {
  return (
    <div className="pg-inbox" data-open="conversation">
      <div className="pg-inbox-list">
        <QueueScreen {...queue} />
      </div>
      <a className="pg-btn pg-btn--quiet pg-back" href={backHref}>
        Back to {queue.title}
      </a>
      <section className="pg-inbox-conversation" aria-label="The conversation">
        <header className="pg-conversation-hd">
          <div className="pg-conversation-subject">
            <h1>{conversation.subject}</h1>
            <div className="pg-conversation-chips">
              <Chip>{conversation.holeName}</Chip>
              {conversation.sortNote ? <Chip>{conversation.sortNote}</Chip> : null}
              {conversation.assigneeName ? (
                <Chip>Assigned to {conversation.assigneeName}</Chip>
              ) : null}
              {conversation.promisedChip ? <Chip>{conversation.promisedChip}</Chip> : null}
            </div>
          </div>
          <ConversationTools {...tools} isDone={conversation.isDone} />
        </header>
        <div className="pg-thread">
          {conversation.messages.map((message, index) => (
            <ThreadMessage
              key={index}
              who={message.who}
              from={message.from}
              context={message.context}
              time={message.time}
              body={message.body}
            />
          ))}
        </div>
        {conversation.isDone ? null : <AnswerArea {...conversation.answer} />}
        {conversation.snoozedNotice ? (
          <div className="pg-card pg-plain-notice">
            <b>{conversation.snoozedNotice.title}</b>
            <span>{conversation.snoozedNotice.words}</span>
          </div>
        ) : null}
        {conversation.doneNotice ? (
          <div className="pg-card pg-plain-notice">
            <b>{conversation.doneNotice.title}</b>
            <span>{conversation.doneNotice.words}</span>
            <div>
              <button
                type="button"
                className="pg-btn pg-btn--secondary pg-btn--sm"
                onClick={() =>
                  void reopenConversationAction({ conversationId: tools.conversationId })
                }
              >
                Reopen
              </button>
            </div>
          </div>
        ) : null}
      </section>
      <aside className="pg-inbox-details" aria-label="Customer details">
        <div className="conv-details-group">
          <div className="conv-person">
            <Avatar size={44} fill="var(--line-soft)" ink="var(--ink)">
              {initialsOf(details.name)}
            </Avatar>
            <span className="conv-person-words">
              <b>{details.name}</b>
              {details.email ? <span className="conv-person-email">{details.email}</span> : null}
            </span>
          </div>
          <dl className="conv-facts">
            {details.facts.map((fact) => (
              <div key={fact.label}>
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </aside>
    </div>
  );
}
