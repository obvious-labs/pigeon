import type { ReactNode } from 'react';
import './person-row.css';

export interface PersonRowProps {
  /** The person's avatar, from the Avatar component. */
  avatar: ReactNode;
  name: string;
  /** The person's role, e.g. "Head of customers". */
  role: string;
  email: string;
  /**
   * Trailing controls (the owner's Manage menu). Absent when the viewer
   * has none — a member's roster renders the row exactly as before.
   */
  actions?: ReactNode;
}

/**
 * One teammate on the team page.
 * Cut from design/prototypes/team.html (#team member rows).
 */
export function PersonRow({ avatar, name, role, email, actions }: PersonRowProps) {
  return (
    <div className="pg-person-row">
      {avatar}
      <div className="pg-person-row-words">
        <b>{name}</b>
        <span>{role}</span>
      </div>
      <code className="pg-person-row-email">{email}</code>
      {actions ? <div className="pg-person-row-actions">{actions}</div> : null}
    </div>
  );
}
