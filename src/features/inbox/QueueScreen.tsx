'use client';

/**
 * The queue column: title and count, the five show filters (URL-backed,
 * so a filter survives a reload), the rows, Show more. Composes the
 * design-system Filter, Marker, Chip, ConversationRow and EmptyState with
 * the same .pg-queue markup the ConversationList pattern draws (the
 * pattern's own pills are not clickable, and W-14 needs working filters).
 */
import { useRouter } from 'next/navigation';

import { Chip } from '../../../design/system/components/Chip';
import { ConversationRow } from '../../../design/system/patterns/inbox/conversation-row/ConversationRow';
import { EmptyState } from '../../../design/system/components/EmptyState';
import { Filter } from '../../../design/system/components/Filter';
import { Marker } from '../../../design/system/components/Marker';
import '../../../design/system/patterns/inbox/conversation-list/conversation-list.css';
import type { QueueRowView } from './view';
import './inbox.css';

interface QueueFilterView {
  key: string;
  label: string;
  pressed: boolean;
  href: string;
}

export interface QueueScreenProps {
  title: string;
  /** The open count in words, e.g. "61 open". */
  count: string;
  /** A quiet line under the count, e.g. the Needs-a-human queue's note. */
  sub?: string;
  /**
   * The over-limit notice under the queue header (W-67), drawn the way
   * the prototype's #inbox-limit-reached state does: messages still
   * arrive, so the notice says what waits and the way out, not an error.
   */
  notice?: {
    head: string;
    line: string;
    href: string;
    action: string;
  };
  filters: QueueFilterView[];
  rows: QueueRowView[];
  /** The open conversation's row href, marked aria-current. */
  activeHref?: string;
  /** Shown instead of the rows when nothing matches the filter. */
  empty?: { title: string; words: string };
  /** The next page's address; a plain link a server page can render. */
  showMoreHref?: string;
}

export function QueueScreen({
  title,
  count,
  sub,
  notice,
  filters,
  rows,
  activeHref,
  empty,
  showMoreHref,
}: QueueScreenProps) {
  const router = useRouter();
  return (
    <section className="pg-queue" aria-label="Conversations">
      <header className="pg-queue-head">
        <h1 className="pg-queue-title">{title}</h1>
        <span className="pg-queue-count">{count}</span>
      </header>
      {sub ? <p className="pg-queue-sub">{sub}</p> : null}
      {notice ? (
        <p className="pg-notice" role="status">
          <b>{notice.head}</b> {notice.line} <a href={notice.href}>{notice.action}</a>
        </p>
      ) : null}
      <fieldset aria-label="Show" className="pg-queue-pills">
        {filters.map((filter) => (
          <Filter
            key={filter.key}
            pressed={filter.pressed}
            onClick={() => {
              router.push(filter.href);
            }}
          >
            {filter.label}
          </Filter>
        ))}
      </fieldset>
      <div className="pg-queue-rows">
        {rows.length === 0 && empty ? (
          <EmptyState title={empty.title} role="status">
            {empty.words}
          </EmptyState>
        ) : (
          rows.map((row) => (
            <ConversationRow
              key={row.id}
              href={row.href}
              label={row.label}
              name={row.name}
              marker={<Marker kind={row.markerKind} />}
              time={row.time}
              subject={row.subject}
              snippet={row.snippet}
              chip={
                <>
                  <Chip tone={row.chipTone}>{row.chipLabel}</Chip>
                  {/* W-34: the handoff rows say why Ami stepped back. */}
                  {row.reasonChip ? <Chip tone="solid">{row.reasonChip}</Chip> : null}
                </>
              }
              current={row.href === activeHref || undefined}
            />
          ))
        )}
        {showMoreHref ? (
          <a className="pg-show-more" href={showMoreHref}>
            Show more
          </a>
        ) : null}
      </div>
    </section>
  );
}
