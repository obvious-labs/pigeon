import type { CSSProperties } from 'react';
import './marker.css';

export type MarkerKind =
  | 'bug'
  | 'billing'
  | 'how-to'
  | 'feature-request'
  | 'urgent'
  | 'needs-a-human'
  | 'kind-words'
  | 'shooed'
  | 'custom';

export interface MarkerProps {
  /** Each pigeonhole keeps one marker color everywhere it appears (STORYBOOK.md rule). */
  kind?: MarkerKind;
}

const MARKER_VAR: Record<MarkerKind, string> = {
  bug: 'var(--marker-bug)',
  billing: 'var(--marker-billing)',
  'how-to': 'var(--marker-how-to)',
  'feature-request': 'var(--marker-feature-request)',
  urgent: 'var(--marker-urgent)',
  'needs-a-human': 'var(--marker-needs-a-human)',
  'kind-words': 'var(--marker-kind-words)',
  shooed: 'var(--marker-shooed)',
  custom: 'var(--marker-custom)',
};

const MARKER_ON_INK_VAR: Record<MarkerKind, string> = {
  bug: 'var(--marker-bug-on-ink)',
  billing: 'var(--marker-billing-on-ink)',
  'how-to': 'var(--marker-how-to-on-ink)',
  'feature-request': 'var(--marker-feature-request-on-ink)',
  urgent: 'var(--marker-urgent-on-ink)',
  'needs-a-human': 'var(--marker-needs-a-human-on-ink)',
  'kind-words': 'var(--marker-kind-words-on-ink)',
  shooed: 'var(--marker-shooed-on-ink)',
  custom: 'var(--marker-custom-on-ink)',
};

export function Marker({ kind = 'custom' }: MarkerProps) {
  return (
    <span
      className="pg-marker"
      style={
        {
          '--pg-marker': MARKER_VAR[kind],
          '--pg-marker-on-ink': MARKER_ON_INK_VAR[kind],
        } as CSSProperties
      }
    />
  );
}
