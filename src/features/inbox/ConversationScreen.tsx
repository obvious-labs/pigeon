/**
 * The conversation screen (W-16, W-17): the queue column beside the open
 * thread and the customer details. W-16 asks for the thread, the customer
 * facts and the sort note; snooze, done and move come from
 * ConversationTools. Ami's answer work (draft, evidence, approve, undo,
 * take-over, failure, low-confidence, pause) renders under the thread
 * from AnswerArea (T4). The screen is a server component: its
 * interactive acts — the tools, the answer work, Reopen — are the client
 * leaves it composes.
 */
import { Avatar } from '@design/components/Avatar';
import { Chip } from '@design/components/Chip';
import { Link } from '@design/components/Link';
import { SlotLink } from '@design/components/slot-link';
import { AMI_COPY } from '@/core/ami/copy';
import { ThreadMessage } from '@design/patterns/inbox/thread-message/ThreadMessage';
import { ReopenButton } from './ReopenButton';
import { linkMessageBody } from './message-links';
import type { QueueScreenProps } from './QueueScreen';
import type { ConversationToolsProps } from './ConversationTools';
import type { AnswerAreaProps } from './AnswerArea';
import { AnswerArea } from './AnswerArea';
import { QueueScreen } from './QueueScreen';
import { ConversationTools } from './ConversationTools';
import { initialsOf } from '@/core/shared/names';
import type { ThreadMessageView } from './view';
// The snoozed and done notices are pg-card pg-plain-notice divs (the
// prototype's markup); nothing else on this route imports Card, so the
// card styles come along here — before inbox.css, so the .pg-plain-notice
// rules win the cascade as they do in the prototype's answer.css.
import '@design/components/card.css';
// The details panel's Earlier rows link with .pg-link (answer.html); the
// panel renders plain anchors, so the link styles come along here.
import '@design/components/link.css';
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
  /** The assignee chip's full words ("Assigned to Wren"), or null. */
  assigneeName: string | null;
  /** "Snoozed until today, 5:00 PM", while the snooze lasts (W-17, CK-5). */
  snoozedChip: string | null;
  /** "Promised a reply today" (W-35), while the holding reply stands. */
  promisedChip: string | null;
  /** "Sent by Wren", once a human's reply went out (W-39). */
  sentByChip: string | null;
  messages: ThreadMessageView[];
  /** The loop-in log lines under the thread (W-38). */
  logLines: string[];
  /** Ami's handoff note under the thread (W-36); null when none. */
  handoffNote: {
    eyebrow: string;
    title: string;
    rule: string;
    facts: string;
    worth: string | null;
  } | null;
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
  /** The company line between the name and the email (answer.html). */
  company: string | null;
  facts: { label: string; value: string }[];
  /** The panel's Connected rows; null when none to show. */
  connected: { rows: { label: string; value: string }[] } | null;
  /** The panel's Earlier rows: linked conversations with their lines. */
  earlier: {
    conversationHref: string;
    subject: string;
    flock: { href: string; words: string } | null;
    answeredBy: string | null;
  }[];
  /** The "Who's on it" rows (W-38); null when Ami never stepped back. */
  whosOnIt: { label: string; rows: { name: string; role: string }[] } | null;
  /** The owner's erasure act (issue #332); absent for non-owners. The
   * control is a client leaf the page hands over whole. */
  eraseCustomer?: React.ReactNode;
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
      <SlotLink className="pg-btn pg-btn--quiet pg-back" href={backHref}>
        {/* D-20 (Dec 9 sweep): the phone back link carries the back arrow
         * and names the list it returns to (D-1's routing keeps that list
         * beside the thread). */}
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          width="16"
          height="16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M10 3 L5 8 L10 13" />
        </svg>
        <span>Back to {queue.title}</span>
      </SlotLink>
      <section className="pg-inbox-conversation" aria-label="The conversation">
        <header className="pg-conversation-hd">
          <div className="pg-conversation-subject">
            <h1>{conversation.subject}</h1>
            <div className="pg-conversation-chips">
              <Chip>{conversation.holeName}</Chip>
              {conversation.sortNote ? <Chip>{conversation.sortNote}</Chip> : null}
              {conversation.assigneeName ? <Chip>{conversation.assigneeName}</Chip> : null}
              {conversation.snoozedChip ? <Chip>{conversation.snoozedChip}</Chip> : null}
              {conversation.promisedChip ? <Chip>{conversation.promisedChip}</Chip> : null}
              {conversation.sentByChip ? <Chip tone="green">{conversation.sentByChip}</Chip> : null}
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
              // D-18 (Dec 9 sweep): URLs in messages are links — the
              // design system renders segments; the app owns the
              // segmentation so no message text is ever raw HTML.
              segments={linkMessageBody(message.body)}
            />
          ))}
          {conversation.logLines.map((line) => (
            <p key={line} className="pg-t-meta" data-testid="log-line">
              {line}
            </p>
          ))}
        </div>
        {conversation.handoffNote ? (
          <section className="pg-handoff-note" data-testid="handoff-note">
            <div className="pg-handoff-note-hd">
              <h2>{conversation.handoffNote.title}</h2>
              <span className="pg-t-eyebrow">{conversation.handoffNote.eyebrow}</span>
            </div>
            <div>
              <b>{AMI_COPY.handoffRuleLabel}</b>
              <p>{conversation.handoffNote.rule}</p>
            </div>
            <div>
              <b>{AMI_COPY.handoffFactsLabel}</b>
              <p>{conversation.handoffNote.facts}</p>
            </div>
            {conversation.handoffNote.worth ? (
              <div>
                <b>{AMI_COPY.handoffWorthLabel}</b>
                <p>{conversation.handoffNote.worth}</p>
              </div>
            ) : null}
          </section>
        ) : null}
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
              <ReopenButton conversationId={tools.conversationId} />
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
              {details.company ? <span>{details.company}</span> : null}
              {/* D-16 (Dec 9 sweep): the placeholder visitor address is
               * hidden at the data seam; with no saved email the panel
               * says so instead of showing internal plumbing. */}
              {details.email ? (
                <span className="conv-person-email">{details.email}</span>
              ) : (
                <span className="conv-person-email">No email yet</span>
              )}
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
        {details.connected ? (
          <section className="conv-details-group" aria-label="Connected" data-testid="connected">
            <span className="pg-t-label">Connected</span>
            {details.connected.rows.map((row) => (
              <div key={row.label} className="conv-connected-row">
                <span>{row.label}</span>
                <span>{row.value}</span>
              </div>
            ))}
          </section>
        ) : null}
        {details.earlier.length > 0 ? (
          <section className="conv-details-group" aria-label="Earlier" data-testid="earlier">
            <span className="pg-t-label">Earlier</span>
            {details.earlier.map((row) => (
              <div key={row.conversationHref} className="pg-earlier-row">
                <Link href={row.conversationHref}>{row.subject}</Link>
                {row.flock ? (
                  <Link href={row.flock.href}>{row.flock.words}</Link>
                ) : row.answeredBy ? (
                  <span>{row.answeredBy}</span>
                ) : null}
              </div>
            ))}
          </section>
        ) : null}
        {details.whosOnIt ? (
          <div className="conv-details-group" data-testid="whos-on-it">
            <b>{details.whosOnIt.label}</b>
            {details.whosOnIt.rows.length === 0 ? (
              // D-17 (Dec 9 sweep): the heading never stands over nothing —
              // an unstaffed handoff says so and offers the Assign act,
              // which lives in the header's tools.
              <p className="conv-whos-on-it-empty">No one yet. Assign someone from the header.</p>
            ) : (
              <ul className="conv-whos-on-it">
                {details.whosOnIt.rows.map((row) => (
                  <li
                    key={row.name}
                    className={row.role === AMI_COPY.suggestedByAmiRole ? 'suggested' : ''}
                  >
                    <b>{row.name}</b> <span>{row.role}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
        {details.eraseCustomer ? (
          <div className="conv-details-group" data-testid="erase-customer">
            <span className="pg-t-label">Danger zone</span>
            {details.eraseCustomer}
          </div>
        ) : null}
      </aside>
    </div>
  );
}
