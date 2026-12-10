'use client';

import { useState, useTransition } from 'react';

import { Chip } from '@design/components/Chip';

import type { ActionResult } from '@/core/shared/action-result';

import { ACTIVITY_END_LINE, type AmiActivityPage, type AmiActivityView } from './view';

/**
 * One log row, exactly as the server component drew it before paging
 * (the prototype's row: time, headline, evidence-or-context, chip).
 */
function FeedRow({ row }: { row: AmiActivityView }) {
  return (
    <div className="ami-log-row">
      <span className="pg-row-time ami-log-time">{row.time}</span>
      <span className="ami-log-words">
        <span className="ami-log-headline">{row.headline}</span>
        {row.evidence ? (
          <span className="ami-log-context">{row.evidence}</span>
        ) : row.context ? (
          <span className="ami-log-context">{row.context}</span>
        ) : null}
      </span>
      <Chip tone={row.chip.tone}>{row.chip.words}</Chip>
    </div>
  );
}

/**
 * The activity feed's rows with the Show older control (todo_FcBLXcfK):
 * the log pages `ACTIVITY_PAGE_SIZE` rows at a time, and "Show older"
 * appends the next page through the server action — the log's history is
 * reachable without ever loading more than one page at a time. When no
 * rows remain, the honest end line replaces the button.
 *
 * CK-4's split by who acted lives here, not in the page, because one
 * cursor stream pages the whole log: an older page can hold a person's
 * steps, and they belong under "What the team did" wherever they land.
 */
export function AmiActivityFeed({
  initialRows,
  initialCursor,
  loadOlder,
}: {
  initialRows: AmiActivityView[];
  /** Cursor to the page after the rows the server just rendered; null at the log's end. */
  initialCursor: string | null;
  loadOlder: (cursor: string) => Promise<ActionResult<AmiActivityPage>>;
}) {
  const [rows, setRows] = useState(initialRows);
  const [nextCursor, setNextCursor] = useState(initialCursor);
  const [pending, startTransition] = useTransition();

  const showOlder = () => {
    const cursor = nextCursor;
    if (!cursor) return;
    startTransition(async () => {
      const result = await loadOlder(cursor);
      if (!result.ok) return;
      setRows((current) => [...current, ...result.data.rows]);
      setNextCursor(result.data.nextCursor);
    });
  };

  // CK-4: Ami's steps under "What Ami did this morning", a person's own
  // Snooze, Done or Reopen under "What the team did" — the same split the
  // server page drew when the log was one fixed list.
  const amiRows = rows.filter((row) => row.byAmi);
  const teamRows = rows.filter((row) => !row.byAmi);

  return (
    <>
      <section aria-label="What Ami did this morning" className="pg-card ami-log">
        <div className="ami-log-head">
          <h2>What Ami did this morning</h2>
          <span className="ami-log-note">Every step is logged</span>
        </div>
        {amiRows.length === 0 ? (
          <p className="ami-log-empty">Nothing yet. Ami logs every step here.</p>
        ) : (
          amiRows.map((row) => <FeedRow key={row.id} row={row} />)
        )}
      </section>

      {teamRows.length > 0 ? (
        <section aria-label="What the team did" className="pg-card ami-log">
          <div className="ami-log-head">
            <h2>What the team did</h2>
            <span className="ami-log-note">Every step is logged</span>
          </div>
          {teamRows.map((row) => (
            <FeedRow key={row.id} row={row} />
          ))}
        </section>
      ) : null}

      <div className="ami-log-foot">
        {rows.length > 0 && nextCursor ? (
          <button
            type="button"
            className="pg-btn pg-btn--secondary pg-btn--sm ami-log-older"
            onClick={showOlder}
            disabled={pending}
          >
            Show older
          </button>
        ) : null}
        {rows.length > 0 && !nextCursor ? <p className="ami-log-end">{ACTIVITY_END_LINE}</p> : null}
      </div>
    </>
  );
}
