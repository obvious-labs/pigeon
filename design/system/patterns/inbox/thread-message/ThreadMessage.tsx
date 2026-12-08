import './thread-message.css';

export type ThreadMessageFrom = 'person' | 'ami' | 'team';

export interface ThreadMessageProps {
  /** Who wrote it, e.g. "Ami" or "Wren Castellanos". */
  who: string;
  /** Muted words after the name, e.g. "drafted" or the team name. */
  context?: string;
  /** When it was written, in mono, e.g. "10:38 AM". */
  time: string;
  body: string;
  /** Ami's and the team's messages carry the violet treatment, right-aligned. */
  from?: ThreadMessageFrom;
}

/**
 * One message inside the conversation thread.
 * Cut from design/prototypes/answer.html (#inbox conversation).
 */
export function ThreadMessage({ who, context, time, body, from = 'person' }: ThreadMessageProps) {
  return (
    <div className={from === 'person' ? 'pg-msg' : `pg-msg pg-msg--${from}`}>
      <div className="pg-msg-who">
        <span className="pg-msg-who-what">
          <span>{who}</span>
          {context ? <span className="pg-msg-muted">{context}</span> : null}
        </span>
        <span className="pg-msg-time">{time}</span>
      </div>
      <p className="pg-msg-body">{body}</p>
    </div>
  );
}
