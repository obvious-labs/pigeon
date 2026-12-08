import type { ReactNode } from 'react';
import './side-item.css';

export type SideItemKind = 'view' | 'pigeonhole';

export interface SideItemProps {
  kind?: SideItemKind;
  current?: boolean;
  href?: string;
  /** For pigeonholes: the marker element at the start of the row. */
  marker?: ReactNode;
  /** The open count at the end of the row, if any. */
  count?: ReactNode;
  /** Accessible name including the count, e.g. "Inbox, 61 open". */
  label: string;
  children: ReactNode;
}

/**
 * One view or pigeonhole in the sidebar.
 * Cut from design/prototypes/answer.html (drawn in every shell state, e.g. #inbox).
 */
export function SideItem({
  kind = 'view',
  current,
  href,
  marker,
  count,
  label,
  children,
}: SideItemProps) {
  const className = `pg-side-item${kind === 'pigeonhole' ? ' pg-side-item--hole' : ''}`;
  return (
    <a
      className={className}
      href={href}
      aria-current={current ? 'page' : undefined}
      aria-label={label}
    >
      {marker}
      <span>{children}</span>
      {count !== undefined ? (
        <span
          className={`pg-side-count${kind === 'pigeonhole' ? ' pg-side-count--hole' : ''}`}
        >
          {count}
        </span>
      ) : null}
    </a>
  );
}
