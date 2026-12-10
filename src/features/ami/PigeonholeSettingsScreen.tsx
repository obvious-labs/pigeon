import type { MarkerKind } from '@design/components/Marker';
import type { ActionResult } from '@/core/shared/action-result';
import type { AutonomyLevel } from '@/core/ami/settings';
import { NewPigeonholeButton } from './NewPigeonholeButton';
import { PigeonholeTable } from './PigeonholeTable';
import { SortingSandbox } from './SortingSandbox';
import { SuggestionBanner } from './SuggestionBanner';
import './pigeonhole-settings.css';

export interface PigeonholeRowView {
  id: string;
  name: string;
  description: string;
  marker: MarkerKind;
  goesTo: string;
  autonomy: string;
  /** The hole's immutable slug — the reserved kind's identity (A-11). */
  nameKey: string;
  /** The raw destination for the edit dialog's prefill: a member id,
   * a special (ami/everyone/nobody), or null when unassigned. */
  goesToValue: string | null;
  /** The raw autonomy for the edit dialog's prefill. */
  autonomyValue: string;
}

export interface PigeonholeSettingsScreenProps {
  /** The sidebar's "New pigeonhole" row deep-links here with ?new=1. */
  openNew: boolean;
  holes: PigeonholeRowView[];
  members: Array<{ id: string; name: string }>;
  /** The dialog's destination options: the members, then the specials. */
  goesToOptions: Array<{ value: string; label: string }>;
  /** The app edge's server actions, passed down so features import no app code. */
  addPigeonhole: (input: {
    name: string;
    description: string;
    goesTo: string | null;
    /** The Autonomy picker's level; the dialog always sends what it shows
     * (W-47, Dec 10 decision: the picker is honored on create). */
    autonomy: AutonomyLevel;
  }) => Promise<ActionResult<null>>;
  editPigeonhole: (input: {
    pigeonholeId: string;
    name: string;
    description: string;
    goesTo: string | null;
    /** Omitted for a reserved hole: its chip is the behavior, no level to set (A-11). */
    autonomy?: string;
  }) => Promise<ActionResult<null>>;
  /** Ami's suggestion banner (W-47): null when the workspace already has
   * the suggested hole or the visitor dismissed it this visit. */
  suggestion: {
    headline: string;
    line: string;
    name: string;
    description: string;
  } | null;
  /** The suggestion's Add it edge: creates the hole, owned as W-47 arranges. */
  addSuggestedPigeonhole: () => Promise<ActionResult<null>>;
  /** The sorting sandbox's live sort (W-48): null when no model is wired. */
  trySorting: (text: string) => Promise<{ holeName: string; why: string; next: string }>;
}

/**
 * The Pigeonholes settings screen (T6, W-45..W-48): the tune prototype's
 * table of holes — description, destination, autonomy. A server component
 * (OD10-09): its interactive parts — the New and Edit dialogs, the
 * suggestion banner, the sorting sandbox — are the client leaves it
 * composes. A taken name is refused with the prototype's words; holes are
 * never deleted, merged or reordered (W-48).
 */
export function PigeonholeSettingsScreen({
  openNew,
  holes,
  members,
  goesToOptions,
  addPigeonhole,
  editPigeonhole,
  suggestion,
  addSuggestedPigeonhole,
  trySorting,
}: PigeonholeSettingsScreenProps) {
  return (
    <div className="pigeonhole-settings">
      <div className="pigeonhole-settings-head">
        <div>
          <h1 className="pg-t-page">Pigeonholes</h1>
          <p className="pg-t-body pigeonhole-settings-lead">
            Describe each one in plain words. Ami sorts by the description, so changing the words
            changes the sorting.
          </p>
        </div>
        <NewPigeonholeButton
          members={members}
          goesToOptions={goesToOptions}
          addPigeonhole={addPigeonhole}
          editPigeonhole={editPigeonhole}
        />
      </div>

      {suggestion ? (
        <SuggestionBanner suggestion={suggestion} addSuggestedPigeonhole={addSuggestedPigeonhole} />
      ) : null}

      <div className="pigeonhole-settings-columns">
        <PigeonholeTable
          openNew={openNew}
          holes={holes}
          members={members}
          goesToOptions={goesToOptions}
          addPigeonhole={addPigeonhole}
          editPigeonhole={editPigeonhole}
        />

        <SortingSandbox trySorting={trySorting} />
      </div>
    </div>
  );
}
