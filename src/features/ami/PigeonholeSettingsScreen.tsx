'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { Button } from '@design/components/Button';
import { Card } from '@design/components/Card';
import { Chip } from '@design/components/Chip';
import { Dialog, DialogScrim } from '@design/components/Dialog';
import { Field } from '@design/components/Field';
import { Marker, type MarkerKind } from '@design/components/Marker';
import { Segmented } from '@design/components/Segmented';
import { Select } from '@design/components/Select';
import { Textarea } from '@design/components/Textarea';
import {
  RULE_MAX_LENGTH,
  autonomyGuide,
  autonomyPickGuide,
  autonomyLabel,
  isAutonomyLevel,
  type AutonomyLevel,
} from '@/core/ami/settings';
import { SORT_SAMPLES } from '@/core/ami/sandbox';
import type { ActionResult } from '@/core/shared/action-result';
import './pigeonhole-settings.css';

export interface PigeonholeRowView {
  id: string;
  name: string;
  description: string;
  marker: MarkerKind;
  goesTo: string;
  autonomy: string;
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
  }) => Promise<ActionResult<null>>;
  editPigeonhole: (input: {
    pigeonholeId: string;
    name: string;
    description: string;
    goesTo: string | null;
    autonomy: string;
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

const SEGMENTED_LEVELS: AutonomyLevel[] = ['draft_only', 'ask_first', 'send'];

/** The chip tone an autonomy level draws (the prototype's mapping). */
function autonomyTone(autonomy: string): 'neutral' | 'violet' | 'green' | 'solid' {
  if (autonomy === 'Ask first') return 'violet';
  if (autonomy === 'Send') return 'green';
  if (autonomy === 'Never Ami') return 'solid';
  return 'neutral';
}

/**
 * The Pigeonholes settings screen (T6, W-45..W-48): the tune prototype's
 * table of holes — description, destination, autonomy — with the New
 * pigeonhole and Edit dialogs. A taken name is refused with the
 * prototype's words; holes are never deleted, merged or reordered (W-48).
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
  const router = useRouter();
  const [dialog, setDialog] = useState<'new' | PigeonholeRowView | null>(openNew ? 'new' : null);
  // "No thanks" hides the banner for this visit; a reload brings it back
  // until the hole exists, which is the only durable dismissal (W-47).
  const [suggestionDismissed, setSuggestionDismissed] = useState(false);

  const close = () => setDialog(null);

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
        <div className="pigeonhole-settings-action">
          <Button onClick={() => setDialog('new')}>New pigeonhole</Button>
        </div>
      </div>

      {suggestion && !suggestionDismissed ? (
        <div className="pg-banner" aria-live="polite">
          <div>
            <b>{suggestion.headline}</b>
            <span className="pg-banner-line">{suggestion.line}</span>
          </div>
          <div className="pigeonhole-settings-banner-actions">
            <Button
              tone="secondary"
              onClick={() => {
                void addSuggestedPigeonhole().then((result) => {
                  if (result.ok) router.refresh();
                });
              }}
            >
              Add it
            </Button>
            <Button tone="secondary" onClick={() => setSuggestionDismissed(true)}>
              No thanks
            </Button>
          </div>
        </div>
      ) : null}

      <div className="pigeonhole-settings-columns">
        <Card>
          <div className="pigeonhole-settings-table">
            {holes.map((hole) => (
              <button
                key={hole.id}
                type="button"
                className="pigeonhole-settings-row"
                aria-label={`Edit ${hole.name}`}
                onClick={() => setDialog(hole)}
              >
                <span className="pigeonhole-settings-marker">
                  <Marker kind={hole.marker} />
                </span>
                <span className="pigeonhole-settings-name-desc">
                  <span className="pigeonhole-settings-name">{hole.name}</span>
                  <span className="pigeonhole-settings-desc">{hole.description}</span>
                </span>
                <span className="pigeonhole-settings-goes">
                  <span className="pg-t-meta">Goes to</span>
                  <span className="pigeonhole-settings-owner">{hole.goesTo}</span>
                </span>
                <span className="pigeonhole-settings-chip">
                  <Chip tone={autonomyTone(hole.autonomy)}>{hole.autonomy}</Chip>
                </span>
              </button>
            ))}
            <button
              type="button"
              className="pigeonhole-settings-row pigeonhole-settings-add"
              aria-label="New pigeonhole"
              onClick={() => setDialog('new')}
            >
              <span className="pigeonhole-settings-add-mark">+</span> New pigeonhole
            </button>
          </div>
        </Card>

        <SortingSandbox trySorting={trySorting} />
      </div>

      {dialog ? (
        <PigeonholeDialog
          hole={dialog === 'new' ? null : dialog}
          members={members}
          goesToOptions={goesToOptions}
          addPigeonhole={addPigeonhole}
          editPigeonhole={editPigeonhole}
          onClose={close}
        />
      ) : null}
    </div>
  );
}

/**
 * The "New pigeonhole" and "Edit <name>" dialogs (W-45..W-47), the tune
 * prototype's exact fields: Name with its hint, Description with its live
 * count and sorting note, Goes to with the member and special destinations,
 * and the autonomy segmented control with its guide lines.
 */
function PigeonholeDialog({
  hole,
  members,
  goesToOptions,
  addPigeonhole,
  editPigeonhole,
  onClose,
}: {
  hole: PigeonholeRowView | null;
  members: Array<{ id: string; name: string }>;
  goesToOptions: PigeonholeSettingsScreenProps['goesToOptions'];
  addPigeonhole: PigeonholeSettingsScreenProps['addPigeonhole'];
  editPigeonhole: PigeonholeSettingsScreenProps['editPigeonhole'];
  onClose: () => void;
}) {
  const router = useRouter();
  const isNew = hole === null;
  const [name, setName] = useState(hole?.name ?? '');
  const [description, setDescription] = useState(hole?.description ?? '');
  // The prototype preselects the first member (Wren); a hole keeps its own
  // destination, and an unassigned hole starts on the special "Nobody".
  const [goesTo, setGoesTo] = useState<string>(
    hole ? (hole.goesToValue ?? 'nobody') : (members[0]?.id ?? 'ami'),
  );
  const [level, setLevel] = useState<AutonomyLevel>(
    hole && isAutonomyLevel(hole.autonomyValue) ? hole.autonomyValue : 'draft_only',
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const nameId = 'pigeonhole-name';
  const descriptionId = 'pigeonhole-description';
  const goesToId = 'pigeonhole-settings-goes-to';

  const goesToGuide = (() => {
    const member = members.find((m) => m.id === goesTo);
    if (member) return `${member.name} is assigned each new conversation here.`;
    if (goesTo === 'ami') return 'Ami handles each new conversation here.';
    if (goesTo === 'everyone') return 'Every new conversation here is for the whole team.';
    if (goesTo === 'nobody') return 'Nobody is assigned new conversations here.';
    return null;
  })();

  const save = async () => {
    setSaving(true);
    try {
      const result = isNew
        ? await addPigeonhole({ name, description, goesTo })
        : await editPigeonhole({
            pigeonholeId: hole.id,
            name,
            description,
            goesTo: goesTo === '' ? null : goesTo,
            autonomy: level,
          });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onClose();
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <DialogScrim />
      <Dialog
        title={isNew ? 'New pigeonhole' : `Edit ${hole.name}`}
        alert={error !== null}
        describedBy={error ? `${nameId}-error` : undefined}
        // Escape closes through the Dialog's own handler (an alert
        // intentionally holds, per the Dialog contract).
        onClose={onClose}
        actions={
          <>
            <Button onClick={() => void save()} disabled={saving}>
              {isNew ? 'Add pigeonhole' : 'Save pigeonhole'}
            </Button>
            <Button tone="quiet" onClick={onClose}>
              Cancel
            </Button>
          </>
        }
      >
        <div className="pigeonhole-settings-dialog">
          <Field
            label="Name"
            id={nameId}
            state={error ? 'error' : 'default'}
            error={error ?? undefined}
            hint="A word or two your team already says, like Billing."
          >
            <input
              id={nameId}
              className="pg-input"
              value={name}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${nameId}-error ${nameId}-hint` : `${nameId}-hint`}
              onChange={(event) => {
                setName(event.target.value);
                setError(null);
              }}
            />
          </Field>

          <Field label="Description" id={descriptionId}>
            <Textarea
              id={descriptionId}
              rows={3}
              value={description}
              maxLength={RULE_MAX_LENGTH}
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>
          <div className="pigeonhole-settings-description-meta">
            <span className="pg-t-meta">
              Ami sorts by this description, so changing the words changes the sorting.
            </span>
          </div>

          <div className="pg-field">
            <label className="pg-t-ui" htmlFor={goesToId}>
              Goes to
            </label>
            <Select
              id={goesToId}
              value={goesTo}
              aria-describedby={goesToGuide ? `${goesToId}-guide` : undefined}
              onChange={(event) => setGoesTo(event.target.value)}
            >
              {goesToOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
            {goesToGuide ? (
              <p
                id={`${goesToId}-guide`}
                className="pg-t-meta pigeonhole-settings-guide"
                aria-live="polite"
              >
                {goesToGuide}
              </p>
            ) : null}
          </div>

          <div>
            <Segmented
              label="Autonomy"
              options={SEGMENTED_LEVELS.map((levelValue) => autonomyLabel(levelValue))}
              selected={SEGMENTED_LEVELS.indexOf(level)}
              onSelect={(index) => setLevel(SEGMENTED_LEVELS[index] ?? 'draft_only')}
            />
            <p className="pg-t-meta" aria-live="polite">
              {autonomyGuide(level)}
              <br />
              <span className="pg-autonomy-guide">{autonomyPickGuide(level)}</span>
            </p>
          </div>
        </div>
      </Dialog>
    </>
  );
}

/**
 * The "Try the sorting" sandbox (W-48): the tune prototype's dark panel
 * with three sample messages, a typed message, and a "Would land in"
 * verdict. The panel starts empty (CK-3: no verdict before anything is
 * tried); a sample click or "Try it" runs the workspace's real Ami model
 * through the passed edge and draws the hole's own words as the why.
 */
function SortingSandbox({
  trySorting,
}: {
  trySorting: PigeonholeSettingsScreenProps['trySorting'];
}) {
  const [selected, setSelected] = useState<number | null>(0);
  const [typed, setTyped] = useState('');
  // CK-3: the prototype's example verdict read as if a sort had already
  // run. The panel opens with no verdict; the first run fills it.
  const [verdict, setVerdict] = useState<{
    holeName: string;
    why: string;
    next: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const run = async (text: string, sampleIndex: number | null) => {
    setRunning(true);
    setError(null);
    try {
      const result = await trySorting(text);
      setVerdict(result);
      setSelected(sampleIndex);
    } catch {
      // Surface the failure in the panel; the visitor can retry or type
      // another message. The server action's words stay in the log.
      setError('Ami could not sort that just now. Try again in a moment.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="pigeonhole-settings-panel pg-card--ink pg-on-ink">
      <div className="pigeonhole-settings-panel-head">
        <h2 className="pg-t-card">Try the sorting</h2>
        <span className="pigeonhole-settings-panel-line">
          Pick a message and see where it would land, and why.
        </span>
      </div>
      <fieldset className="pigeonhole-settings-samples" aria-label="Sample messages">
        {SORT_SAMPLES.map((sample, index) => (
          <button
            key={sample}
            type="button"
            className="pg-sample"
            aria-pressed={selected === index}
            disabled={running}
            onClick={() => void run(`"${sample}"`, index)}
          >
            &quot;{sample}&quot;
          </button>
        ))}
      </fieldset>
      <div className="pg-field pigeonhole-settings-typed">
        <label className="pg-t-label" htmlFor="pigeonhole-settings-typed">
          Or type a message
        </label>
        <input
          id="pigeonhole-settings-typed"
          className="pg-input"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && typed.trim() !== '' && !running) {
              void run(typed, null);
            }
          }}
        />
      </div>
      <div className="pigeonhole-settings-try">
        <Button
          tone="secondary"
          disabled={typed.trim() === '' || running}
          onClick={() => void run(typed, null)}
        >
          Try it
        </Button>
      </div>
      <div className="pg-result" role="status" aria-live="polite">
        {error ? (
          <span className="pigeonhole-settings-result-why">{error}</span>
        ) : verdict ? (
          <>
            <span className="pg-t-label">Would land in</span>
            <span className="pg-t-result pigeonhole-settings-result-name">{verdict.holeName}</span>
            <span className="pigeonhole-settings-result-why">{verdict.why}</span>
            <span className="pigeonhole-settings-result-next">{verdict.next}</span>
          </>
        ) : (
          // CK-3: nothing tried yet — the panel stays empty rather than
          // showing a verdict the workspace's rows cannot back.
          <span className="pigeonhole-settings-result-why" />
        )}
      </div>
    </div>
  );
}
