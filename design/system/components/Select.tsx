import type { SelectHTMLAttributes } from 'react';
import './select.css';

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement>;

/** A native select; options come through as children, as in the prototypes. */
export function Select({ children, ...rest }: SelectProps) {
  return (
    <select className="pg-select" {...rest}>
      {children}
    </select>
  );
}
