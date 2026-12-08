import type { ReactNode } from 'react';
import './notice.css';

export interface NoticeProps {
  /** status announces politely; alert interrupts, for failures. */
  role?: 'status' | 'alert';
  children: ReactNode;
}

/** A quiet callout on the orange tint; the page's voice, not an alarm. */
export function Notice({ role = 'status', children }: NoticeProps) {
  return (
    <p className="pg-notice" role={role}>
      {children}
    </p>
  );
}
