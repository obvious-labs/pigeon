import type { ReactNode } from 'react';
import { Filter } from '../../../components/Filter';
import './conversation-list.css';

export interface ConversationListFilter {
  label: string;
  /** The one filter currently shown; the rest stay unpressed. */
  pressed?: boolean;
}

export interface ConversationListProps {
  /** The queue's name: "Inbox" or the pigeonhole. */
  title: string;
  /** The open count in words, e.g. "61 open". */
  count: ReactNode;
  /** The show filters; exactly one carries pressed. */
  filters: ConversationListFilter[];
  /** The conversation rows, from the ConversationRow component. */
  rows: ReactNode;
  /** Replaces the rows when nothing matches; pass an EmptyState. */
  empty?: ReactNode;
  /** Pages in the next batch; omit when every row is already shown. */
  onShowMore?: () => void;
}

/**
 * The list column: title, filters, rows, show more.
 * Cut from design/prototypes/answer.html (#inbox, #inbox-empty-queue).
 */
export function ConversationList({
  title,
  count,
  filters,
  rows,
  empty,
  onShowMore,
}: ConversationListProps) {
  return (
    <section className="pg-queue" aria-label="Conversations">
      <header className="pg-queue-head">
        <h1 className="pg-queue-title">{title}</h1>
        <span className="pg-queue-count">{count}</span>
      </header>
      <fieldset aria-label="Show" className="pg-queue-pills">
        {filters.map((filter) => (
          <Filter key={filter.label} pressed={filter.pressed}>
            {filter.label}
          </Filter>
        ))}
      </fieldset>
      <div className="pg-queue-rows">
        {empty ?? rows}
        {onShowMore ? (
          <button type="button" className="pg-show-more" onClick={onShowMore}>
            Show more
          </button>
        ) : null}
      </div>
    </section>
  );
}
