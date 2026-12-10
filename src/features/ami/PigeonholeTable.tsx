'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { Card } from '@design/components/Card';
import { Chip } from '@design/components/Chip';
import { Marker } from '@design/components/Marker';
import { Toast } from '@design/components/Toast';
import { reservedAutonomyFor } from '@/core/ami/autonomy';
import { autonomyLabel } from '@/core/ami/settings';
import type { PigeonholeRowView, PigeonholeSettingsScreenProps } from './PigeonholeSettingsScreen';
import { PigeonholeDialog } from './PigeonholeDialog';
import { useSavedPigeonholeToast } from './useSavedPigeonholeToast';

/** The chip tone an autonomy level draws (the prototype's mapping). */
function autonomyTone(autonomy: string): 'neutral' | 'violet' | 'green' | 'solid' {
  if (autonomy === 'Ask first') return 'violet';
  if (autonomy === 'Send') return 'green';
  if (autonomy === 'Never Ami') return 'solid';
  return 'neutral';
}

/**
 * The holes table (W-45, W-48): the tune prototype's table of holes —
 * description, destination, autonomy — with its Edit dialogs and the
 * add-row. A client leaf (OD10-09): the settings screen composes it from
 * the server. Holes are never deleted, merged or reordered (W-48).
 */
export function PigeonholeTable({
  openNew,
  holes,
  members,
  goesToOptions,
  addPigeonhole,
  editPigeonhole,
}: {
  openNew: boolean;
  holes: PigeonholeRowView[];
  members: PigeonholeSettingsScreenProps['members'];
  goesToOptions: PigeonholeSettingsScreenProps['goesToOptions'];
  addPigeonhole: PigeonholeSettingsScreenProps['addPigeonhole'];
  editPigeonhole: PigeonholeSettingsScreenProps['editPigeonhole'];
}) {
  const [dialog, setDialog] = useState<'new' | PigeonholeRowView | null>(openNew ? 'new' : null);
  // CK-9: the save confirmation outlives the dialog that drew it.
  const { saved, onSaved } = useSavedPigeonholeToast();

  // Closing a dialog also drops the ?new=1 deep link from the address
  // (CK-7): a reload after Cancel would otherwise reopen the dialog. The
  // replace keeps the back button's history intact.
  const router = useRouter();
  const close = () => {
    setDialog(null);
    if (openNew) {
      router.replace('/pigeonhole-settings', { scroll: false });
    }
  };

  return (
    <>
      {saved ? <Toast>Pigeonhole saved: {saved}</Toast> : null}
      <Card>
        <div className="pigeonhole-settings-table">
          {holes.map((hole) => {
            // A-11: the chip word for a reserved hole comes from the
            // behavior its slug carries — the same words the server's
            // ReservedAutonomyError refusal uses — never from the stored
            // level, which a pre-guard workspace may have left at Draft
            // only (the Dec 10 production finding on #247).
            const reservedChipLabel = reservedAutonomyFor(hole.nameKey);
            return (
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
                  <Chip tone={autonomyTone(reservedChipLabel ?? hole.autonomy)}>
                    {reservedChipLabel
                      ? // The reserved chip speaks the behavior's words
                        // (Never Ami, No reply), from the slug's identity.
                        autonomyLabel(reservedChipLabel)
                      : hole.autonomy}
                  </Chip>
                </span>
              </button>
            );
          })}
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

      {dialog ? (
        <PigeonholeDialog
          hole={dialog === 'new' ? null : dialog}
          members={members}
          goesToOptions={goesToOptions}
          addPigeonhole={addPigeonhole}
          editPigeonhole={editPigeonhole}
          onClose={close}
          onSaved={onSaved}
        />
      ) : null}
    </>
  );
}
