import type { ReactNode } from 'react';
import './conversation-row.css';

export interface ConversationRowProps {
  /** Where the row links. */
  href: string;
  /** Accessible name: "name in Pigeonhole. Subject. Chip. Time." */
  label: string;
  /** Who the conversation is with, next to the marker. */
  name: string;
  /** The pigeonhole marker, from the Marker component. */
  marker?: ReactNode;
  /** When the last message came in, in mono, e.g. "10:36 AM". */
  time: string;
  subject: string;
  /** One line of the last message; the row truncates it. */
  snippet: string;
  /** The status chip, from the Chip component. */
  chip?: ReactNode;
  /** The row the person has open carries aria-current. */
  current?: boolean;
}

/**
 * One conversation in the queue.
 * Cut from design/prototypes/answer.html (#inbox queue rows).
 */
export function ConversationRow({
  href,
  label,
  name,
  marker,
  time,
  subject,
  snippet,
  chip,
  current,
}: ConversationRowProps) {
  return (
    <a
      className="pg-row"
      href={href}
      aria-current={current ? 'true' : undefined}
      aria-label={label}
    >
      <span className="pg-row-top">
        <span>
          {marker}
          {name}
        </span>
        <span className="pg-row-time">{time}</span>
      </span>
      <span className="pg-row-subject">{subject}</span>
      <span className="pg-row-snip">{snippet}</span>
      {chip}
    </a>
  );
}
