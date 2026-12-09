import type { ReactNode } from 'react';
import './chip.css';

export type ChipTone = 'neutral' | 'violet' | 'green' | 'orange' | 'solid';

export interface ChipProps {
  /** neutral = default; violet/green/orange = semantic tints; solid = on strong cards. */
  tone?: ChipTone;
  /** lg = the detail page header's larger chips (flock.css). */
  size?: 'md' | 'lg';
  children: ReactNode;
}

/** Class string mirrors the prototypes' .pg-chip markup exactly. */
export function chipClass(tone: ChipTone = 'neutral', size: 'md' | 'lg' = 'md'): string {
  const parts = ['pg-chip'];
  if (tone !== 'neutral') parts.push(`pg-chip--${tone}`);
  if (size !== 'md') parts.push(`pg-chip--${size}`);
  return parts.join(' ');
}

export function Chip({ tone = 'neutral', size = 'md', children }: ChipProps) {
  return <span className={chipClass(tone, size)}>{children}</span>;
}
