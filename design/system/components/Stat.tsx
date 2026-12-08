import type { ReactNode } from 'react';
import './stat.css';

export type StatTone = 'default' | 'on-ink';

export interface StatProps {
  /** The number or short fact, e.g. "38". */
  value: ReactNode;
  /** What the number means, e.g. "answered alone today". */
  label: ReactNode;
  /** on-ink = the dark stat inside the plan card. */
  tone?: StatTone;
}

/** One number and what it means, on a card or on ink. */
export function Stat({ value, label, tone = 'default' }: StatProps) {
  return (
    <div className={tone === 'on-ink' ? 'pg-stat pg-stat--ink' : 'pg-stat'}>
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}
