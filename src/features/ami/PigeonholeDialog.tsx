'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { Button } from '@design/components/Button';
import { Chip } from '@design/components/Chip';
import { Dialog, DialogScrim } from '@design/components/Dialog';
import { Field } from '@design/components/Field';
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
import { reservedAutonomyFor } from '@/core/ami/autonomy';
import type { PigeonholeRowView } from './PigeonholeSettingsScreen';
import type { PigeonholeSettingsScreenProps } from './PigeonholeSettingsScreen';

/**
 * The "New pigeonhole" and "Edit <name>" dialogs (W-45..W-47), the tune
 * prototype's exact fields: Name with its hint, Description with its live
 * count and sorting note, Goes to with the member and special destinations,
 * and the autonomy segmented control with its guide lines. A client leaf
 * (OD10-09): the settings screen composes it from the server.
 */
export function PigeonholeDialog({
  hole,
  members,
  goesToOptions,
  addPigeonhole,
  editPigeonhole,
  onClose,
  onSaved,
}: {
  hole: PigeonholeRowView | null;
  members: Array<{ id: string; name: string }>;
  goesToOptions: PigeonholeSettingsScreenProps['goesToOptions'];
  addPigeonhole: PigeonholeSettingsScreenProps['addPigeonhole'];
  editPigeonhole: PigeonholeSettingsScreenProps['editPigeonhole'];
  onClose: () => void;
  /** CK-9: the owner draws the save confirmation; the dialog unmounts on close. */
  onSaved: (holeName: string) => void;
}) {
  const router = useRouter();
  const isNew = hole === null;
  const [name, setName] = useState(hole?.name ?? '');
  const [description, setDescription] = useState(hole?.description ?? '');
  // A hole keeps its own destination; an unassigned hole starts on the
  // special Unassigned destination (CK-9: one word for the empty assignee,
  // here and in the row). A new hole starts Unassigned too (todo_wpWBWhoh,
  // Dec 10 retest after #253): the creator does not silently become the
  // owner of every new queue, and the saved row reads Unassigned like the
  // existing ones. (An earlier comment claimed the prototype preselects the
  // first member; no prototype holds a new-hole dialog — only edit screens
  // prefilling the hole's own destination.)
  const [goesTo, setGoesTo] = useState<string>(hole ? (hole.goesToValue ?? 'nobody') : 'nobody');
  const [level, setLevel] = useState<AutonomyLevel>(
    hole && isAutonomyLevel(hole.autonomyValue) ? hole.autonomyValue : 'draft_only',
  );
  // A-11: a reserved hole's behavior is the product's chip word (Never Ami,
  // No reply), not a level. The dialog echoes it back untouched on save and
  // shows the chip in place of the segmented control, so no edit of a
  // reserved hole can ever ask the domain to write a real level. The slug
  // decides reservedness, not the stored level: a pre-guard workspace's
  // Draft only on a reserved hole must not bring the control back (the
  // Dec 10 production finding on #247).
  const reservedAutonomy = hole ? reservedAutonomyFor(hole.nameKey) : null;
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
    if (goesTo === 'nobody') return 'No one is assigned new conversations here.';
    return null;
  })();

  const save = async () => {
    setSaving(true);
    try {
      const result = isNew
        ? await addPigeonhole({ name, description, goesTo, autonomy: level })
        : await editPigeonhole({
            pigeonholeId: hole.id,
            name,
            description,
            goesTo: goesTo === '' ? null : goesTo,
            // A reserved hole sends no autonomy field at all: its chip is
            // the behavior, and the save must not touch the level (A-11,
            // the Dec 10 production 500). The domain still refuses a real
            // level aimed at a reserved hole, so a stale client fails loud
            // instead of silently rewriting it.
            autonomy: reservedAutonomy ? undefined : level,
          });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onSaved(name);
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
        // Escape closes, like Cancel (CK-7); the library owns the listener.
        // (Held while alert: an error keeps the decision open.)
        onClose={onClose}
        describedBy={error ? `${nameId}-error` : undefined}
        actions={
          // The dialog directive (Dec 10 2026, DESIGN-SYSTEM.md): cancel/
          // secondary left of the primary, which sits rightmost — its DOM
          // order is its tab order (PR #228's pattern, handed back from
          // PR #184's dialog work).
          <>
            <Button tone="quiet" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={() => void save()} disabled={saving}>
              {isNew ? 'Add pigeonhole' : 'Save pigeonhole'}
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

          <Field
            label="Description"
            id={descriptionId}
            // The sorting note is helper text (the dialog directive: helper
            // text hugs its control at --form-gap-control-hint), not its own
            // full-gap row.
            hint="Ami sorts by this description, so changing the words changes the sorting."
          >
            <Textarea
              id={descriptionId}
              rows={3}
              value={description}
              maxLength={RULE_MAX_LENGTH}
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>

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
            {reservedAutonomy ? (
              // A-11: reserved holes render their own chip words in place of
              // the segmented control — there is no level to set here.
              <div className="pg-autonomy-reserved">
                <Chip tone="solid">{autonomyLabel(reservedAutonomy)}</Chip>
                <p className="pg-t-meta">
                  {autonomyLabel(reservedAutonomy)} is this hole's behavior: Ami never drafts or
                  sends here, so there is no autonomy level to set.
                </p>
              </div>
            ) : (
              <>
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
              </>
            )}
          </div>
        </div>
      </Dialog>
    </>
  );
}

const SEGMENTED_LEVELS: AutonomyLevel[] = ['draft_only', 'ask_first', 'send'];
