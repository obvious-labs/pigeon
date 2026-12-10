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
  /** The body's link segments (D-18); omit for the plain-text body. */
  segments?: MessageBodySegment[];
}

/**
 * A message body's renderable segments. The default is one plain-text
 * segment (the body whole) — the design system imports no app code, so
 * the caller supplies the link segmentation (the app's linkMessageBody,
 * D-18) or none.
 */
export interface MessageBodySegment {
  text: string;
  /** The href when the segment renders as a link; null for plain text. */
  url: string | null;
}

export function MessageBody({ body, segments }: { body: string; segments?: MessageBodySegment[] }) {
  const parts = segments ?? [{ text: body, url: null }];
  return (
    <p className="pg-msg-body">
      {parts.map((part, index) =>
        part.url ? (
          <a key={index} href={part.url} target="_blank" rel="noopener nofollow">
            {part.text}
          </a>
        ) : (
          part.text
        ),
      )}
    </p>
  );
}

/**
 * One message inside the conversation thread.
 * Cut from design/prototypes/answer.html (#inbox conversation).
 */
export function ThreadMessage({
  who,
  context,
  time,
  body,
  from = 'person',
  segments,
}: ThreadMessageProps) {
  return (
    <div className={from === 'person' ? 'pg-msg' : `pg-msg pg-msg--${from}`}>
      <div className="pg-msg-who">
        <span className="pg-msg-who-what">
          <span>{who}</span>
          {context ? <span className="pg-msg-muted">{context}</span> : null}
        </span>
        <span className="pg-msg-time">{time}</span>
      </div>
      <MessageBody body={body} segments={segments} />
    </div>
  );
}
