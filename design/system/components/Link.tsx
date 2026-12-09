import type { AnchorHTMLAttributes, ReactNode } from 'react';

import { SlotLink } from './slot-link';
import './link.css';

export type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

/** An in-text link, 44px tall for touch; ink at rest, violet on hover. */
export function Link({ href, children, ...rest }: LinkProps): ReactNode {
  return (
    <SlotLink className="pg-link" href={href} {...rest}>
      {children}
    </SlotLink>
  );
}
