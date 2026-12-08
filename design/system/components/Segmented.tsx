import { useRef, useState } from 'react';

import './segmented.css';

export interface SegmentedProps {
  /** Accessible name for the group, e.g. "How to connect Stripe". */
  label: string;
  /** The two or three options, in display order. */
  options: string[];
  /** The option chosen first; the control is uncontrolled after that. */
  selected?: number;
  onSelect?: (index: number) => void;
}

/**
 * Two or three pill buttons in a row; the pressed one is the choice.
 * Roving tabindex with arrow keys, as the tabs guidance in STORYBOOK.md asks.
 */
export function Segmented({ label, options, selected = 0, onSelect }: SegmentedProps) {
  const [active, setActive] = useState(selected);
  const buttonsRef = useRef<Array<HTMLButtonElement | null>>([]);

  const choose = (index: number) => {
    setActive(index);
    onSelect?.(index);
    buttonsRef.current[index]?.focus();
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const step = event.key === 'ArrowRight' ? 1 : -1;
    choose((active + step + options.length) % options.length);
  };

  return (
    <div className="pg-seg" role="group" aria-label={label} onKeyDown={onKeyDown}>
      {options.map((option, index) => (
        <button
          key={option}
          type="button"
          aria-pressed={index === active}
          tabIndex={index === active ? 0 : -1}
          ref={(el) => {
            buttonsRef.current[index] = el;
          }}
          onClick={() => choose(index)}
        >
          {option}
        </button>
      ))}
    </div>
  );
}
