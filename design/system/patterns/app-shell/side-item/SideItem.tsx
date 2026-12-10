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
  children: ReactNode;
}

/**
 * One view or pigeonhole in the sidebar.
 * Cut from design/prototypes/answer.html (drawn in every shell state, e.g. #inbox).
 *
 * The accessible name comes from the link's own words (name and count) —
 * never an aria-label override: WCAG 2.5.3 / axe label-content-name-mismatch
 * fails when the name reorders or renames the visible text.
 */
export function SideItem({
  kind = 'view',
  current,
  href,
  marker,
  count,
  children,
}: SideItemProps) {
  const className = `pg-side-item${kind === 'pigeonhole' ? ' pg-side-item--hole' : ''}`;
  const name = typeof children === 'string' ? children : undefined;
  return (
    <a
      className={className}
      href={href}
      aria-current={current ? 'page' : undefined}
    >
      {marker}
      {/* Long names truncate on one line (side-item.css); the truncation is
          visual only — the full name stays in the link's own words, so the
          accessible name still reads "Feature request" (WCAG 2.5.3: never
          an aria-label override) — and `title` surfaces it on hover. */}
      <span className="pg-side-name" title={name}>
        {children}
      </span>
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
