import './side-find.css';

export interface SideFindProps {
  /** Text the field starts with, if any. */
  defaultValue?: string;
  /** Runs with the field's value on Enter, and with '' when Escape clears it. */
  onSearch?: (value: string) => void;
}

/**
 * Find at the top of the sidebar.
 * Cut from design/prototypes/answer.html (drawn in every shell state, e.g. #inbox).
 */
export function SideFind({ defaultValue = '', onSearch }: SideFindProps) {
  return (
    <div className="pg-side-find">
      <span className="pg-side-find-icon">
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          width={14}
          height={14}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
        >
          <circle cx="7" cy="7" r="4.5" />
          <path d="M10.5 10.5 L14 14" />
        </svg>
      </span>
      <input
        type="search"
        className="pg-side-find-field"
        aria-label="Find"
        placeholder="Find"
        autoComplete="off"
        defaultValue={defaultValue}
        onKeyDown={(event) => {
          if (!onSearch) return;
          if (event.key === 'Enter') onSearch(event.currentTarget.value);
          if (event.key === 'Escape') {
            event.currentTarget.value = '';
            onSearch('');
          }
        }}
      />
    </div>
  );
}
