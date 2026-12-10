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
  /**
   * CK-2 (2026-12-09): a replayed step 4 shows the levels the pigeonholes
   * carry today and warns before the click. First-run omits both — its
   * screen is unchanged — because there is nothing yet to overwrite.
   */
  replay?: boolean;
  currentLevels?: { name: string; autonomy: AutonomyLevel }[];
  onBack: () => void;
  onRelease: () => void;
  onChoose: (level: AutonomyLevel) => void;
}

function levelLabel(level: AutonomyLevel): string {
  return LEASH_LEVELS.find((entry) => entry.value === level)?.label ?? level;
}

export function StepLeash(props: StepLeashProps) {
  // A local binding so the guard below narrows it for the map (TS18048).
  const currentLevels = props.currentLevels;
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
      {props.replay && currentLevels && currentLevels.length > 0 && (
        <div className="ob-replay-levels">
          <p className="ob-replay-levels-title">Where your pigeonholes sit today</p>
          <ul className="ob-current-levels">
            {currentLevels.map((row) => (
              <li key={row.name}>
                <b>{row.name}</b>
                <span>{levelLabel(row.autonomy)}</span>
              </li>
            ))}
          </ul>
          {/* The plain warning the finding asked for, before the click.
              Truthful about what the release actually does (Q-5), in the
              build owner's own words (CK-2 retest, 2026-12-09): the release
              moves the holes still on their starting level; the ones the
              team changed in Pigeonholes settings keep their level. The
              list above is what “today” means, row by row. */}
          <p className="ob-release-warn" role="note">
            Pigeonholes still on their starting level move to {levelLabel(props.chosen)}. Ones you
            changed keep their level.
          </p>
        </div>
      )}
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
