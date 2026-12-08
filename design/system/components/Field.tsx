import type { ReactNode } from 'react';
import './field.css';

export type FieldState = 'default' | 'error';
export type FieldSize = 'md' | 'sm';

export interface FieldProps {
  /** The visible label, always above the control. */
  label: string;
  /** id of the control this field labels; the hint and error ids derive from it. */
  id: string;
  /** error = 2.5px border on the input and an announcing error line. */
  state?: FieldState;
  /** sm = the 44px fields inside dense cards (tune.html); md is the 52px default. */
  size?: FieldSize;
  /** Meta line under the control: format hints, counts. */
  hint?: ReactNode;
  /** What went wrong and what to do; replaces the hint's job when present. */
  error?: string;
  /** The control itself: an .pg-input, textarea or Select. */
  children: ReactNode;
}

/** Class string mirrors the prototypes' .pg-field markup exactly. */
export function fieldClass(size: FieldSize = 'md'): string {
  return size === 'sm' ? 'pg-field pg-field--sm' : 'pg-field';
}

export function Field({
  label,
  id,
  state = 'default',
  size = 'md',
  hint,
  error,
  children,
}: FieldProps) {
  return (
    <div className={fieldClass(size)}>
      <label htmlFor={id}>{label}</label>
      {children}
      {state === 'error' && error ? (
        <span id={`${id}-error`} className="pg-field-error" role="alert">
          {error}
        </span>
      ) : null}
      {hint ? (
        <span id={`${id}-hint`} className="pg-field-hint">
          {hint}
        </span>
      ) : null}
    </div>
  );
}
