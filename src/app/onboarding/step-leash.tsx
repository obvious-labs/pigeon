import { Button } from '@design/components/Button';
import { StepEyebrow } from './setup-wizard';
import type { AutonomyLevel } from '@/core/setup/service';

/** The three leash levels, word for word from the prototype's step-4 fieldset
 *  (first-run.html onboarding-autonomy): one starting autonomy for every
 *  pigeonhole, each with its explanation under it. */
const LEASH_LEVELS: { value: AutonomyLevel; label: string; note: string }[] = [
  {
    value: 'draft_only',
    label: 'Draft only',
    note: 'Ami writes every reply and a person sends it.',
  },
  {
    value: 'ask_first',
    label: 'Ask first',
    note: 'Ami sends after one tap of approval.',
  },
  {
    value: 'send',
    label: 'Send',
    note: 'Ami replies on its own and logs what it did.',
  },
];

interface StepLeashProps {
  chosen: AutonomyLevel;
  pending: boolean;
  onBack: () => void;
  onRelease: () => void;
  onChoose: (level: AutonomyLevel) => void;
}

export function StepLeash(props: StepLeashProps) {
  return (
    <>
      <StepEyebrow n={4} />
      <h1 className="pg-t-page ob-step-heading" tabIndex={-1}>
        How long a leash?
      </h1>
      <p className="pg-t-lead ob-onboard-lead">
        Pick a starting point for every pigeonhole. You can loosen or tighten each one later.
      </p>
      <fieldset className="ob-choices">
        <legend className="pg-visually-hidden">Starting autonomy</legend>
        {LEASH_LEVELS.map((level) => (
          <button
            key={level.value}
            type="button"
            className="pg-choice"
            aria-pressed={props.chosen === level.value}
            onClick={() => props.onChoose(level.value)}
          >
            <b>{level.label}</b>
            <span>{level.note}</span>
          </button>
        ))}
      </fieldset>
      <div className="ob-step-actions">
        <Button tone="secondary" size="lg" disabled={props.pending} onClick={props.onBack}>
          Back
        </Button>
        <Button size="lg" disabled={props.pending} onClick={props.onRelease}>
          Release Ami
        </Button>
      </div>
    </>
  );
}
