import type { ReactNode } from 'react';
import './chip.css';

export type ChipTone = 'neutral' | 'violet' | 'green' | 'orange' | 'solid';

export interface ChipProps {
  /** neutral = default; violet/green/orange = semantic tints; solid = on strong cards. */
  tone?: ChipTone;
  children: ReactNode;
}

/** Class string mirrors the prototypes' .pg-chip markup exactly. */
export function chipClass(tone: ChipTone = 'neutral'): string {
  const parts = ['pg-chip'];
  if (tone !== 'neutral') parts.push(`pg-chip--${tone}`);
  return parts.join(' ');
}

export function Chip({ tone = 'neutral', children }: ChipProps) {
  return <span className={chipClass(tone)}>{children}</span>;
}
