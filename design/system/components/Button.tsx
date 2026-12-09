import type { CSSProperties, ReactNode } from 'react';
import './button.css';

export type ButtonTone = 'primary' | 'secondary' | 'quiet';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps {
  /** primary = the screen's one filled action; secondary = the rest; quiet = minor actions. */
  tone?: ButtonTone;
  size?: ButtonSize;
  /**
   * 'submit' for the one button a form submits with a pointer click
   * (W-44's checker finding: a hard-coded type="button" left the Add-rule
   * form submitting on Enter only). Everything else stays type="button",
   * the safe default inside and outside forms.
   */
  type?: 'button' | 'submit';
  /** Toggle buttons (autonomy pills) carry the pressed state. */
  pressed?: boolean;
  /** While the action runs: a spinner, disabled, aria-busy; the label stays. */
  busy?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  style?: CSSProperties;
  /** Screen-scoped hook class (e.g. ob-sign-out) alongside the pg-btn classes. */
  className?: string;
  'aria-label'?: string;
  /** Popup state, handed down by MenuPopover (the dock's Menu button). */
  'aria-expanded'?: boolean;
  'aria-haspopup'?: 'menu' | 'dialog';
  children: ReactNode;
}

/** Class string mirrors the prototypes' .pg-btn markup exactly. */
export function buttonClass(
  tone: ButtonTone = 'primary',
  size: ButtonSize = 'md',
  pressed = false,
  busy = false,
): string {
  const parts = ['pg-btn'];
  if (tone !== 'primary') parts.push(`pg-btn--${tone}`);
  if (size !== 'md') parts.push(`pg-btn--${size}`);
  if (pressed) parts.push('pg-btn--pressed');
  if (busy) parts.push('pg-btn--busy');
  return parts.join(' ');
}

export function Button({
  tone = 'primary',
  size = 'md',
  type = 'button',
  pressed,
  busy,
  disabled,
  onClick,
  style,
  className,
  'aria-label': ariaLabel,
  'aria-expanded': ariaExpanded,
  'aria-haspopup': ariaHaspopup,
  children,
}: ButtonProps) {
  return (
    <button
      type={type}
      className={[buttonClass(tone, size, pressed === true, busy === true), className]
        .filter(Boolean)
        .join(' ')}
      aria-pressed={pressed === undefined ? undefined : pressed}
      aria-busy={busy || undefined}
      aria-expanded={ariaExpanded}
      aria-haspopup={ariaHaspopup}
      disabled={disabled || busy}
      onClick={onClick}
      style={style}
      aria-label={ariaLabel}
    >
      {busy ? <span className="pg-btn-spinner" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}
