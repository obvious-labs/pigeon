import type { ReactNode } from 'react';
import './count-badge.css';

export type CountBadgeVariant = 'default' | 'hole';

export interface CountBadgeProps {
  children: ReactNode;
  /** hole = the pigeonhole rows' own count; it keeps its color even when
   * the row is the current one (the prototypes' pg-side-count--hole). */
  variant?: CountBadgeVariant;
}

/**
 * The little mono count at the end of a sidebar row ("61", "6 of 6",
 * "6 drafts"). The current row's badge turns white — a rule of the row,
 * not of the badge, so it stays in side-item.css.
 */
export function CountBadge({ children, variant = 'default' }: CountBadgeProps) {
  return (
    <span className={variant === 'hole' ? 'pg-count pg-count--hole' : 'pg-count'}>{children}</span>
  );
}
