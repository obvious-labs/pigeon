import './switch.css';

export interface SwitchProps {
  checked: boolean;
  /** Called after the switch is pressed, with the next state. */
  onToggle?: (next: boolean) => void;
  /** A switch draws no words: it needs an accessible name. */
  'aria-label': string;
}

/** The prototype's switch: a role="switch" button with an <i> track and knob. */
export function Switch({ checked, onToggle, 'aria-label': ariaLabel }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      className="pg-switch"
      onClick={() => onToggle?.(!checked)}
    >
      <i />
    </button>
  );
}
