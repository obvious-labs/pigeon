import type { CSSProperties } from 'react';
import './skeleton.css';

export interface SkeletonProps {
  /** Block width; a number is px, a string passes through (e.g. '40%'). */
  width?: number | string;
  /** Block height in px; the default matches one line of body text. */
  height?: number;
  className?: string;
  style?: CSSProperties;
}

/**
 * One placeholder block for content still on its way, pulsed by the
 * stylesheet. Decorative by itself: wrap a group of them in a labelled
 * region (role="status") so assistive tech announces the wait — the
 * AmiWaiting pattern composes it that way.
 */
export function Skeleton({ width, height, className, style }: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      className={className ? `pg-skeleton ${className}` : 'pg-skeleton'}
      style={{ width, height, ...style }}
    />
  );
}
