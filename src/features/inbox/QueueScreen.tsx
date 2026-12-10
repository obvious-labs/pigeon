/**
 * The queue column: title and count, the five show filters (URL-backed,
 * so a filter survives a reload), the rows, Show more. A server component
 * (OD10-09): the filters are links to the filter's URL — aria-current
 * marks the pressed one, no client state — and so is Show more. Composes
 * the design-system Marker, Chip, ConversationRow and EmptyState with the
 * same .pg-queue markup the ConversationList pattern draws (the pattern's
 * own pills are not clickable, and W-14 needs working filters).
 */
import { Chip } from '@design/components/Chip';
import { ConversationRow } from '@design/patterns/inbox/conversation-row/ConversationRow';
import { EmptyState } from '@design/components/EmptyState';
import { SlotLink } from '@design/components/slot-link';
import { Marker } from '@design/components/Marker';
import '@design/patterns/inbox/conversation-list/conversation-list.css';
import '@design/components/filter.css';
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
  empty?: {
    title: string;
    words: string;
    /**
     * Day one (woc_empty1): the three ways first mail arrives, each an
     * action to take now. Rendered under the words.
     */
    checklist?: {
      words: string;
      hint: string;
      href: string;
      action: string;
    }[];
    /** The Gmail sync freshness line while the first mail is awaited. */
    fresh?: string;
  };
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
  return (
    <section className="pg-queue" aria-label="Conversations">
      <header className="pg-queue-head">
        <h1 className="pg-queue-title">{title}</h1>
        <span className="pg-queue-count">{count}</span>
      </header>
      {sub ? <p className="pg-queue-sub">{sub}</p> : null}
      {notice ? (
        <p className="pg-notice" role="status">
          <b>{notice.head}</b> {notice.line} <SlotLink href={notice.href}>{notice.action}</SlotLink>
        </p>
      ) : null}
      <fieldset aria-label="Show" className="pg-queue-pills">
        {filters.map((filter) => (
          <SlotLink
            key={filter.key}
            className="pg-filter"
            href={filter.href}
            aria-current={filter.pressed ? 'page' : undefined}
          >
            <span>{filter.label}</span>
          </SlotLink>
        ))}
      </fieldset>
      <div className="pg-queue-rows">
        {rows.length === 0 && empty ? (
          <EmptyState title={empty.title} role="status">
            {empty.words}
            {empty.checklist ? (
              <ul className="pg-empty-checklist">
                {empty.checklist.map((item) => (
                  <li key={item.words}>
                    <b>{item.words}</b>
                    <span>{item.hint}</span>
                    <a href={item.href}>{item.action}</a>
                  </li>
                ))}
              </ul>
            ) : null}
            {empty.fresh ? <p className="pg-empty-fresh">{empty.fresh}</p> : null}
          </EmptyState>
        ) : (
          rows.map((row) => (
            <ConversationRow
              key={row.id}
              href={row.href}
              name={row.name}
              marker={<Marker kind={row.markerKind} />}
              time={row.time}
              subject={row.subject}
              snippet={row.snippet}
              chip={
                <>
                  <Chip tone={row.chipTone}>{row.chipLabel}</Chip>
                  {/* W-34: the handoff rows say why Ami stepped back;
                      AL-7: the step-back words wear the holding orange. */}
                  {row.reasonChip ? <Chip tone={row.reasonChipTone}>{row.reasonChip}</Chip> : null}
                </>
              }
              current={row.href === activeHref || undefined}
            />
          ))
        )}
        {showMoreHref ? (
          <SlotLink className="pg-show-more" href={showMoreHref}>
            Show more
          </SlotLink>
        ) : null}
      </div>
    </section>
  );
}
