import type { CSSProperties, ReactNode } from 'react';
import './avatar.css';

export interface AvatarProps {
  /** Initials, or any compact content. */
  children: ReactNode;
  /** Size in px: 28, 32 (default), 44 or 64. */
  size?: 28 | 32 | 44 | 64;
  /** Fill and text colors, drawn from the person's hash hue in the prototypes. */
  fill?: string;
  ink?: string;
}

export function Avatar({ children, size, fill, ink }: AvatarProps) {
  const className = size === undefined || size === 32 ? 'pg-av' : `pg-av pg-av--${size}`;
  const style = {
    ...(fill || ink
      ? ({ '--pg-av-fill': fill, '--pg-av-ink': ink } as CSSProperties)
      : {}),
  };
  return <span className={className} style={style}>{children}</span>;
}
