import './side-find.css';

export interface SideFindProps {
  /** Placeholder and accessible name; the prototypes say "Find". */
  placeholder?: string;
}

export function SideFind({ placeholder = 'Find' }: SideFindProps) {
  return (
    <div className="pg-side-find">
      <span className="pg-side-find-icon">
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          width="14"
          height="14"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        >
          <circle cx="7" cy="7" r="4.5" />
          <path d="M10.5 10.5 L14 14" />
        </svg>
      </span>
      <input
        type="search"
        className="pg-side-find-field"
        aria-label={placeholder}
        placeholder={placeholder}
      />
    </div>
  );
}
