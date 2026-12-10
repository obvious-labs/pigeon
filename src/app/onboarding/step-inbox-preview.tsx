import { formatPreviewTime, type RecentMailPreviewRow } from '@/core/setup/preview';
import { ACTION_FAILED } from '@/core/shared/error-words';

/**
 * The step-1 past-mail preview's list (the hardcoded-samples defect,
 * 2026-12-09): the connected branch's "Bring in past mail?" section used to
 * render the first-run prototype's placeholder rows — Bird Seed demo
 * customers, literal JSX — as if they were the connected user's own past
 * mail. This component renders only what the mailbox fetch returned, or the
 * honest state when it returned nothing or failed. The row anatomy is the
 * prototype's (`li.ob-sample` > `.ob-sample-words` > `b` + `span`, with the
 * `pg-t-meta` time), and the loading line reuses the words the connected
 * state already says while it looks. Split from step-inbox.tsx so tests can
 * render each state without importing the server-action module.
 */

export type MailPreviewState =
  | { phase: 'loading' }
  | { phase: 'ready'; rows: RecentMailPreviewRow[] }
  | { phase: 'empty' }
  | { phase: 'failed' };

export const MAIL_PREVIEW_LOOKING = 'Looking for your recent messages.';
export const MAIL_PREVIEW_EMPTY = 'No recent messages in this mailbox yet.';
// woc_er5: the failed state draws the one shared action-failure sentence
// (the hand-built copy is gone); the step stays usable either way.
export const MAIL_PREVIEW_FAILED = ACTION_FAILED;

export function RecentMailPreview({ state }: { state: MailPreviewState }) {
  if (state.phase === 'ready' && state.rows.length === 0) {
    return <RecentMailPreview state={{ phase: 'empty' }} />;
  }
  return (
    <ul className="ob-samples-list ob-history-preview">
      {state.phase === 'loading' && (
        <li className="ob-sample" role="status">
          <span className="ob-sample-words">
            <span>{MAIL_PREVIEW_LOOKING}</span>
          </span>
        </li>
      )}
      {state.phase === 'ready' &&
        state.rows.map((row) => {
          const time = formatPreviewTime(row.receivedAt);
          return (
            <li className="ob-sample" key={row.id}>
              <span className="ob-sample-words">
                <b>{row.sender}</b>
                <span>{row.subject}</span>
              </span>
              {time && <small className="pg-t-meta">{time}</small>}
            </li>
          );
        })}
      {state.phase === 'empty' && (
        <li className="ob-sample" role="status">
          <span className="ob-sample-words">
            <span>{MAIL_PREVIEW_EMPTY}</span>
          </span>
        </li>
      )}
      {state.phase === 'failed' && (
        <li className="ob-sample" role="status">
          <span className="ob-sample-words">
            <span>
              <b>{MAIL_PREVIEW_FAILED.title}</b> {MAIL_PREVIEW_FAILED.words}
            </span>
          </span>
        </li>
      )}
    </ul>
  );
}
