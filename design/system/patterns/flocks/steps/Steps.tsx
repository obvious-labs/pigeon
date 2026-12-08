import './steps.css';

export type StepState = 'done' | 'current' | 'next';

export interface StepItem {
  title: string;
  detail: string;
  state: StepState;
}

export interface StepsProps {
  /** The flock's timeline, shortest first: when, then what. */
  steps: StepItem[];
}

/**
 * The timeline of what happened in a flock.
 * Cut from design/prototypes/flock.html#flock.
 */
export function Steps({ steps }: StepsProps) {
  return (
    <ol className="pg-steps">
      {steps.map((step) => (
        <li
          key={step.title}
          data-state={step.state}
          aria-current={step.state === 'current' ? 'step' : undefined}
        >
          <span>
            <b>{step.title}</b>
            <br />
            {step.detail}
          </span>
        </li>
      ))}
    </ol>
  );
}
