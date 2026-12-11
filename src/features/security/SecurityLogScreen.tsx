'use client';

import { useEffect, useState, useTransition } from 'react';

import { Card } from '@design/components/Card';
import { Chip } from '@design/components/Chip';

import type { ActionResult } from '@/core/shared/action-result';
import { browserViewerZone } from '@/core/shared/viewer-zone';

import {
  SECURITY_LOG_END_LINE,
  securityEventTime,
  type SecurityEventPage,
  type SecurityEventView,
} from './view';
import './security-log.css';

/**
 * The security log's rows with the Show older control (issue #331): the
 * log pages 30 rows at a time, and "Show older" appends the next page
 * through the owner-gated server action. The row clocks start in the
 * request header's zone (the zone the server drew `time` in, so
 * hydration matches) and adopt the browser's own Intl zone after mount,
 * the TZ-1 pattern the activity feed ships.
 */
export function SecurityLogScreen({
  initialRows,
  initialCursor,
  loadOlder,
  timeZone,
}: {
  initialRows: SecurityEventView[];
  /** Cursor to the page after the rows the server just rendered; null at the log's end. */
  initialCursor: string | null;
  loadOlder: (cursor: string) => Promise<ActionResult<SecurityEventPage>>;
  /** The request header's zone (TZ-1): the floor when the browser names no usable zone. */
  timeZone: string;
}) {
  const [rows, setRows] = useState(initialRows);
  const [nextCursor, setNextCursor] = useState(initialCursor);
  const [pending, startTransition] = useTransition();
  const [zone, setZone] = useState(timeZone);
  useEffect(() => {
    const browserZone = browserViewerZone();
    if (browserZone === null || browserZone === timeZone) return;
    setZone(browserZone);
  }, [timeZone]);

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

  return (
    <section className="security-log" aria-label="Security log">
      <h1 className="pg-t-page">Security log</h1>
      <p className="security-log-line">
        Who signed in, and every change to the workspace's security settings.
      </p>
      <Card>
        {rows.length === 0 ? (
          <p className="security-log-empty">
            Nothing recorded yet. Sign-ins and security changes appear here.
          </p>
        ) : (
          rows.map((row) => (
            <div key={row.id} className="security-log-row">
              <span className="pg-row-time security-log-time">
                {securityEventTime(new Date(row.at), zone)}
              </span>
              <span className="security-log-words">
                <span className="security-log-detail">{row.detail}</span>
                {row.actorName ? <span className="security-log-actor">{row.actorName}</span> : null}
              </span>
              <Chip tone={row.chip.tone}>{row.chip.words}</Chip>
            </div>
          ))
        )}
      </Card>
      <div className="security-log-foot">
        {rows.length > 0 && nextCursor ? (
          <button
            type="button"
            className="pg-btn pg-btn--secondary pg-btn--sm"
            onClick={showOlder}
            disabled={pending}
          >
            Show older
          </button>
        ) : null}
        {rows.length > 0 && !nextCursor ? (
          <p className="security-log-end">{SECURITY_LOG_END_LINE}</p>
        ) : null}
      </div>
    </section>
  );
}
