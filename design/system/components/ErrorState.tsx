import type { ReactNode } from 'react';
import { EmptyState } from './EmptyState';

export interface ErrorStateProps {
  /** What happened, e.g. "Something went wrong on our side". */
  title: ReactNode;
  /** Render the title as h1 for whole-page failures like the app error screen. */
  titleAs?: 'b' | 'h1';
  /** alert interrupts by default; pass 'status' for a quiet, inline failure. */
  role?: 'alert' | 'status';
  /** The one thing to do, e.g. Button "Refresh". */
  actions?: ReactNode;
  /** Whether anything was lost and the one thing to do, in a line or two. */
  children: ReactNode;
}

/**
 * The failure voice, on the wording pattern the library builds to: what
 * happened, whether anything was lost, and the one thing to do — the slots
 * hold the caller's copy. Draws the same .pg-empty look the prototype's
 * app-error screen draws (answer.html#app-error): a failure stays calm.
 */
export function ErrorState({
  title,
  titleAs = 'b',
  role = 'alert',
  actions,
  children,
}: ErrorStateProps) {
  return (
    <EmptyState title={title} titleAs={titleAs} role={role} actions={actions}>
      {children}
    </EmptyState>
  );
}
