import type { ReactNode } from 'react';
import './notice.css';

export type NoticeTone = 'failure';

export interface NoticeProps {
  tone?: NoticeTone;
  /** status announces politely; alert interrupts, for failures. A failure
   * tone announces as an alert unless a role is passed. */
  role?: 'status' | 'alert';
  children: ReactNode;
}

/** A quiet callout on the orange tint; the page's voice, not an alarm.
 * The failure tone (woc_er8) draws the failure tint for what did not go
 * through; the words stay the caller's. */
export function Notice({ tone, role, children }: NoticeProps) {
  const announce = role ?? (tone === 'failure' ? 'alert' : 'status');
  return (
    <p
      className={tone === 'failure' ? 'pg-notice pg-notice--failure' : 'pg-notice'}
      role={announce}
    >
      {children}
    </p>
  );
}
