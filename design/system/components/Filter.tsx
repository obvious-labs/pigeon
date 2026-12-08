import type { ReactNode } from 'react';
import './filter.css';

export interface FilterProps {
  pressed?: boolean;
  onClick?: () => void;
  children: ReactNode;
}

/** One queue filter pill; the pressed one is the current filter. */
export function Filter({ pressed = false, onClick, children }: FilterProps) {
  return (
    <button type="button" className="pg-filter" aria-pressed={pressed} onClick={onClick}>
      <span>{children}</span>
    </button>
  );
}
