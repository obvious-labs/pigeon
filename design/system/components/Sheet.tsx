import type { ReactNode } from 'react';
import { useId } from 'react';

import './sheet.css';

export type SheetPosition = 'bottom' | 'top';

export interface SheetProps {
  /** What the sheet is for, e.g. "Snooze until". */
  title: string;
  /** bottom rises from the foot of the screen; top drops from the head. */
  position?: SheetPosition;
  /** Draws the close button; the page dim belongs to DialogScrim. */
  onClose?: () => void;
  /** The drag affordance the prototypes draw on bottom sheets
   * (answer.html #bottom-menu-phone); decorative, never interactive. */
  grab?: boolean;
  /** The choices; pass MenuItem components here. */
  children: ReactNode;
}

/** A phone sheet rising from an edge, as answer.html#inbox-snooze-phone draws it. */
export function Sheet({ title, position = 'bottom', onClose, grab, children }: SheetProps) {
  const titleId = useId();
  return (
    <div
      role="dialog"
      tabIndex={-1}
      aria-labelledby={titleId}
      className={`pg-phone-sheet pg-phone-sheet--${position}`}
    >
      <div className="pg-sheet-head">
        {grab && position === 'bottom' ? (
          <span className="pg-sheet-grab" aria-hidden="true" />
        ) : null}
        <h2 id={titleId} className="pg-sheet-title">
          {title}
        </h2>
        {onClose ? (
          <button type="button" className="pg-sheet-close" aria-label="Close" onClick={onClose}>
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
            >
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </button>
        ) : null}
      </div>
      {children}
    </div>
  );
}
