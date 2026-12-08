import type { ReactNode } from 'react';
import './toast.css';

export interface ToastProps {
  /** The quiet second line, e.g. why a rule was refused. */
  line?: string;
  /** A quiet action beside the text, e.g. Button quiet "Undo". */
  action?: ReactNode;
  children: ReactNode;
}

/** A dark pill at the foot of the screen confirming what just happened. */
export function Toast({ line, action, children }: ToastProps) {
  return (
    <div className="pg-toast" role="status" aria-live="polite">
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
