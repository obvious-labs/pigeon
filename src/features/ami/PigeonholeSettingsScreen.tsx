'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { Button } from '../../../design/system/components/Button';
import { Card } from '../../../design/system/components/Card';
import { Chip } from '../../../design/system/components/Chip';
import { Dialog, DialogScrim } from '../../../design/system/components/Dialog';
import { Field } from '../../../design/system/components/Field';
import { Marker, type MarkerKind } from '../../../design/system/components/Marker';
import { Segmented } from '../../../design/system/components/Segmented';
import { Select } from '../../../design/system/components/Select';
import {
  RULE_MAX_LENGTH,
  autonomyGuide,
  autonomyPickGuide,
  autonomyLabel,
  isAutonomyLevel,
  type AutonomyLevel,
} from '@/core/ami/settings';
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
  }) => Promise<{ error?: string }>;
  editPigeonhole: (input: {
    pigeonholeId: string;
    name: string;
    description: string;
    goesTo: string | null;
    autonomy: string;
  }) => Promise<{ error?: string }>;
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
}: PigeonholeSettingsScreenProps) {
  const [dialog, setDialog] = useState<'new' | PigeonholeRowView | null>(openNew ? 'new' : null);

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
      if (result.error) {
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
            <textarea
              id={descriptionId}
              className="pg-input"
              rows={3}
              value={description}
              maxLength={RULE_MAX_LENGTH}
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>
          <div className="pigeonhole-settings-description-meta">
            <span className="pg-t-data">
              {description.length} of {RULE_MAX_LENGTH}
            </span>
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
