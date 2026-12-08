import type { ReactNode } from 'react';
import { useId } from 'react';

import './dialog.css';

/** The dimmed page behind a dialog or sheet. */
export function DialogScrim() {
  return <div className="pg-scrim" />;
}

export interface DialogProps {
  /** The question or the task, e.g. "Cancel Flock?". */
  title: string;
  /** alertdialog for confirmations that need a decision. */
  alert?: boolean;
  /** Keep the title for screen readers only, as the phone Find dialog does. */
  titleHidden?: boolean;
  /** id of the element that describes the dialog, for aria-describedby. */
  describedBy?: string;
  /** The buttons, right-aligned; pass Button components here. */
  actions?: ReactNode;
  children: ReactNode;
}

/**
 * A centered dialog over a DialogScrim. Under 800px wide it docks to the
 * bottom of the screen, exactly as the prototypes draw it.
 */
export function Dialog({
  title,
  alert = false,
  titleHidden = false,
  describedBy,
  actions,
  children,
}: DialogProps) {
  const titleId = useId();
  return (
    <div
      role={alert ? 'alertdialog' : 'dialog'}
      tabIndex={-1}
      className="pg-dialog"
      aria-labelledby={titleId}
      aria-describedby={describedBy}
    >
      <h2 id={titleId} className={titleHidden ? 'pg-dialog-title pg-visually-hidden' : 'pg-dialog-title'}>
        {title}
      </h2>
      {children}
      {actions ? <div className="pg-dialog-actions">{actions}</div> : null}
    </div>
  );
}
