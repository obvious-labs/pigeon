import type { CSSProperties, ReactNode } from 'react';
import './card.css';

export type CardSurface = 'default' | 'strong' | 'wash' | 'message' | 'on-ink' | 'evidence';

export interface CardProps {
  /** default; strong = emphasized border; wash = violet tint; message = a message on a row;
      on-ink = dark; evidence = dashed evidence block. */
  surface?: CardSurface;
  style?: CSSProperties;
  'aria-label'?: string;
  className?: string;
  children: ReactNode;
}

export function Card({ surface = 'default', style, 'aria-label': ariaLabel, className, children }: CardProps) {
  const modifier = surface === 'default' ? '' : ` pg-card--${surface}`;
  return (
    <div className={`pg-card${modifier}${className ? ` ${className}` : ''}`} style={style} aria-label={ariaLabel}>
      {children}
    </div>
  );
}
