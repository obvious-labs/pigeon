import type { AnchorHTMLAttributes } from 'react';
import './link.css';

export type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement>;

/** An in-text link, 44px tall for touch; ink at rest, violet on hover. */
export function Link({ children, ...rest }: LinkProps) {
  return (
    <a className="pg-link" {...rest}>
      {children}
    </a>
  );
}
