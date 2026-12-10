import type { ReactNode } from 'react';

import { SlotLink } from '../../../components/slot-link';
import './conversation-row.css';

export interface ConversationRowProps {
  /** Where the row links. */
  href: string;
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
 *
 * The accessible name comes from the row's own words (name, time, subject,
 * snippet, chip) — never an aria-label override: WCAG 2.5.3 / axe
 * label-content-name-mismatch fails when the name reorders or renames the
 * visible text. The pigeonhole needs no spelling out: the queue's own
 * heading carries it.
 *
 * D-11 (Dec 9 sweep): a chat row's stored subject IS its first message, so
 * it renders once — as the subject, on up to two lines (`snippetSolo`),
 * with the snippet slot left empty. A row whose chips would stack (D-12:
 * "Sent by Ami" beside "Ami stepped back") wraps them in one
 * `.pg-row-chips` row instead.
 */
export function ConversationRow({
  href,
  name,
  marker,
  time,
  subject,
  snippet,
  chip,
  current,
}: ConversationRowProps) {
  const snippetSolo = snippet === '';
  return (
    <SlotLink
      className="pg-row"
      href={href}
      aria-current={current ? 'true' : undefined}
    >
      <span className="pg-row-top">
        <span>
          {marker}
          {name}
        </span>
        <span className="pg-row-time">{time}</span>
      </span>
      <span className={snippetSolo ? 'pg-row-subject pg-row-subject--solo' : 'pg-row-subject'}>
        {subject}
      </span>
      {snippetSolo ? null : <span className="pg-row-snip">{snippet}</span>}
      {chip ? <span className="pg-row-chips">{chip}</span> : null}
    </SlotLink>
  );
}
