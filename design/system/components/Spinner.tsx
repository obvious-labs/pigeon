import './spinner.css';

export interface SpinnerProps {
  /** Square size in px; 16 sits inline with text, 28 stands alone. */
  size?: number;
  /** What is loading, announced to assistive tech; e.g. "Ami is working". */
  label?: string;
  className?: string;
}

/**
 * The indeterminate progress ring. It announces its label through
 * role="status" and hides the spinning ring itself from assistive tech.
 */
export function Spinner({ size = 16, label = 'Loading', className }: SpinnerProps) {
  return (
    <span role="status" className={className ? `pg-spinner ${className}` : 'pg-spinner'}>
      <svg
        aria-hidden="true"
        className="pg-spinner-ring"
        width={size}
        height={size}
        viewBox="0 0 16 16"
        fill="none"
      >
        <circle cx="8" cy="8" r="6.5" stroke="var(--line)" strokeWidth="2" />
        <path
          d="M14.5 8 A6.5 6.5 0 0 0 8 1.5"
          stroke="var(--violet)"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <span className="pg-spinner-label">{label}</span>
    </span>
  );
}
