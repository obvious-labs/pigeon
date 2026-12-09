import type { ReactNode } from 'react';
import { CountBadge } from './CountBadge';

import { SlotLink } from './slot-link';
import './side-item.css';

export type SideItemKind = 'view' | 'pigeonhole';

export interface SideItemProps {
  kind?: SideItemKind;
  current?: boolean;
  href?: string;
  /** The new-row variant: muted, brightening on hover (the prototypes' --new). */
  new?: boolean;
  /** For pigeonholes: the marker element at the start of the row. */
  marker?: ReactNode;
  /** The open count at the end of the row, if any. */
  count?: ReactNode;
  children: ReactNode;
}

export function SideItem({
  kind = 'view',
  current,
  href,
  new: isNew,
  marker,
  count,
  children,
}: SideItemProps) {
  const className = [
    'pg-side-item',
    kind === 'pigeonhole' ? 'pg-side-item--hole' : '',
    isNew ? 'pg-side-item--new' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const content = (
    <>
      {marker}
      <span>{children}</span>
      {count !== undefined ? (
        <CountBadge variant={kind === 'pigeonhole' ? 'hole' : 'default'}>{count}</CountBadge>
      ) : null}
    </>
  );
  // href stays optional on the API (the previews draw non-navigating
  // rows); without one the row renders the plain anchor it always was.
  if (href === undefined) {
    return <a className={className}>{content}</a>;
  }
  return (
    <SlotLink className={className} href={href} aria-current={current ? 'page' : undefined}>
      {content}
    </SlotLink>
  );
}
