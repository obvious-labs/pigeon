import type { ReactNode } from 'react';
import './empty-state.css';

export interface EmptyStateProps {
  /** What is true, e.g. "Nothing needs you here". */
  title: ReactNode;
  /** Render the title as h1 for whole-page empty states like not-found. */
  titleAs?: 'b' | 'h1';
  /** status announces the state politely; alert interrupts, for failures
   * drawn through ErrorState. */
  role?: 'status' | 'alert';
  /** One or two quiet ways forward; pass Button components here. */
  actions?: ReactNode;
  children: ReactNode;
}

/** The kind voice for a screen with nothing to do yet. */
export function EmptyState({
  title,
  titleAs = 'b',
  role,
  actions,
  children,
}: EmptyStateProps) {
  const titleClass = titleAs === 'h1' ? 'pg-t-section' : undefined;
  return (
    <div className="pg-empty" role={role}>
      {titleAs === 'h1' ? (
        <h1 className={titleClass}>{title}</h1>
      ) : (
        <b className={titleClass}>{title}</b>
      )}
      <span>{children}</span>
      {actions ? <div className="pg-empty-actions">{actions}</div> : null}
    </div>
  );
}
