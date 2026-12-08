import type { ReactNode } from 'react';
import './button.css';

export type ButtonTone = 'primary' | 'secondary' | 'quiet';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps {
  /** primary = the screen's one filled action; secondary = the rest; quiet = minor actions. */
  tone?: ButtonTone;
  size?: ButtonSize;
  disabled?: boolean;
  onClick?: () => void;
  children: ReactNode;
}

/** Class string mirrors the prototypes' .pg-btn markup exactly. */
export function buttonClass(tone: ButtonTone = 'primary', size: ButtonSize = 'md'): string {
  const parts = ['pg-btn'];
  if (tone !== 'primary') parts.push(`pg-btn--${tone}`);
  if (size !== 'md') parts.push(`pg-btn--${size}`);
  return parts.join(' ');
}

export function Button({ tone = 'primary', size = 'md', disabled, onClick, children }: ButtonProps) {
  return (
    <button type="button" className={buttonClass(tone, size)} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}
