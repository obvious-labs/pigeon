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
  /** A confirmation that holds for the decision: Escape does not dismiss it. */
  alert?: boolean;
  /** Keep the title for screen readers only, as the phone Find dialog does. */
  titleHidden?: boolean;
  /** id of the element that describes the dialog, for aria-describedby. */
  describedBy?: string;
  /** The buttons, right-aligned; pass Button components here. The primary
   * action comes last (rightmost), cancel and secondary to its left — DOM
   * order is the tab order, so the row reads Cancel, then primary. */
  actions?: ReactNode;
  /**
   * Closes the dialog on Escape. Omitted for any dialog that closes only
   * through its own buttons.
   */
  onClose?: () => void;
  children: ReactNode;
}

/**
 * A centered native `<dialog>` element over a DialogScrim (OD10-11): the
 * browser's top layer stacks it, traps focus, and exposes dialog semantics
 * for free — no hardcoded role=dialog or aria-modal. Under 800px wide it
 * docks to the bottom of the screen, exactly as the prototypes draw it.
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
  const dialogRef = useRef<HTMLDialogElement>(null);
  // Where focus returns on close: the trigger that held it before the
  // dialog opened (the STORYBOOK contract — focus moves in on open and
  // returns on close). showModal() moves focus in; close() returns it.
  const previouslyFocused = useRef<Element | null>(null);

  useEffect(() => {
    previouslyFocused.current = document.activeElement;
    dialogRef.current?.showModal();
    return () => {
      dialogRef.current?.close();
      const opener = previouslyFocused.current;
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  // Native dialogs fire `cancel` on Escape. The dialog's visibility is
  // owned by React (mount/unmount), so the default dismissal is always
  // prevented; a closable dialog hands the gesture to its owner instead.
  // The listener is attached to the element itself because the dialog's
  // `cancel` event does not bubble — React's delegated onCancel prop never
  // sees it, so Escape used to close the native dialog behind React's
  // back, leaving the scrim mounted and any deep-link param stale (the
  // 2026-12-10 checker walk's two drifts on the pigeonhole dialogs).
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleCancel = (event: Event) => {
      event.preventDefault();
      if (!alert && onClose) onClose();
    };
    dialog.addEventListener('cancel', handleCancel);
    return () => dialog.removeEventListener('cancel', handleCancel);
  }, [alert, onClose]);

  return (
    <dialog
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
    </dialog>
  );
}
