'use client';

import { useState } from 'react';

import { Button } from '@design/components/Button';
import type { PigeonholeSettingsScreenProps } from './PigeonholeSettingsScreen';
import { PigeonholeDialog } from './PigeonholeDialog';

/**
 * The header's "New pigeonhole" act (OD10-09): the client leaf that opens
 * the same New dialog the table's add-row opens. Each side owns its own
 * dialog instance; the two never show together.
 */
export function NewPigeonholeButton({
  members,
  goesToOptions,
  addPigeonhole,
  editPigeonhole,
}: {
  members: PigeonholeSettingsScreenProps['members'];
  goesToOptions: PigeonholeSettingsScreenProps['goesToOptions'];
  addPigeonhole: PigeonholeSettingsScreenProps['addPigeonhole'];
  editPigeonhole: PigeonholeSettingsScreenProps['editPigeonhole'];
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="pigeonhole-settings-action">
        <Button onClick={() => setOpen(true)}>New pigeonhole</Button>
      </div>
      {open ? (
        <PigeonholeDialog
          hole={null}
          members={members}
          goesToOptions={goesToOptions}
          addPigeonhole={addPigeonhole}
          editPigeonhole={editPigeonhole}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
