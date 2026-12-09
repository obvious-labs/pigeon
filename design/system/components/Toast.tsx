import type { ReactNode } from 'react';
import './toast.css';

export type ToastTone = 'failure';

export interface ToastProps {
  tone?: ToastTone;
  /** The quiet second line, e.g. why a rule was refused. */
  line?: string;
  /** A quiet action beside the text, e.g. Button quiet "Undo". */
  action?: ReactNode;
  children: ReactNode;
}

/** A dark pill at the foot of the screen confirming what just happened.
 * The failure variant (woc_er8) draws the failure pill for what did not go
 * through, with the retry as its quiet action. */
export function Toast({ tone, line, action, children }: ToastProps) {
  return (
    <div
      className={tone === 'failure' ? 'pg-toast pg-toast--failure' : 'pg-toast'}
      role="status"
      aria-live="polite"
    >
      {line !== undefined ? (
        <span className="pg-toast-text">
          <span>{children}</span>
          <span className="pg-toast-line">{line}</span>
        </span>
      ) : (
        children
      )}
      {action}
    </div>
  );
}
