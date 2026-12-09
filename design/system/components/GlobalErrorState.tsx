import type { ReactNode } from 'react';
import './global-error.css';

export interface GlobalErrorStateProps {
  /** What happened, e.g. "Something went wrong on our side". */
  title: string;
  /** Whether anything was lost and the one thing to do, in a line or two. */
  line: ReactNode;
  /** The one way forward, e.g. an anchor "Go to sign in". Styled by
   * .pg-root-error-actions; the app's Link and Button stay out on purpose. */
  action?: ReactNode;
}

/**
 * The CSS-only copy for the root boundary (woc_er8): the same failure voice
 * as ErrorState, drawn without the app's tokens, fonts, shell or JS. Next's
 * global-error replaces the whole document, so this one carries raw values
 * in global-error.css and stays legible when everything it lives with has
 * failed.
 */
export function GlobalErrorState({ title, line, action }: GlobalErrorStateProps) {
  return (
    <div className="pg-root-error">
      <b className="pg-root-error-title">{title}</b>
      <span>{line}</span>
      {action ? <div className="pg-root-error-actions">{action}</div> : null}
    </div>
  );
}
