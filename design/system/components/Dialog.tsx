import type { ReactNode } from 'react';
import { useEffect, useId, useRef } from 'react';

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
  /**
   * Closes the dialog on Escape. Omitted for an alertdialog (it holds for
   * the decision) or any dialog that closes only through its own buttons.
   */
  onClose?: () => void;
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
  onClose,
  children,
}: DialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  // Where focus returns on close: the trigger that held it before the
  // dialog opened (the STORYBOOK contract — focus moves in on open and
  // returns on close).
  const previouslyFocused = useRef<Element | null>(null);

  useEffect(() => {
    previouslyFocused.current = document.activeElement;
    // The dialog is focusable itself (tabIndex=-1), so keyboard users land
    // inside it; screen readers announce it via the labelled title.
    dialogRef.current?.focus();
    return () => {
      const opener = previouslyFocused.current;
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  useEffect(() => {
    if (alert || !onClose) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [alert, onClose]);

  return (
    <div
      role={alert ? 'alertdialog' : 'dialog'}
      tabIndex={-1}
      ref={dialogRef}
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
