'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { Button } from '@design/components/Button';
import { Dialog, DialogScrim } from '@design/components/Dialog';
import { Field } from '@design/components/Field';
import type { ActionResult } from '@/core/shared/action-result';

/**
 * The "Rename workspace" dialog (W-49), the tune prototype's exact words:
 * title "Rename workspace", field "Workspace name" prefilled with the
 * current name, actions "Save name" and "Cancel". Every screen reads the
 * workspace name from the one organization row, so the revalidate after a
 * save shows the new name everywhere at once.
 */
export function RenameWorkspaceDialog({
  currentName,
  rename,
  onClose,
}: {
  currentName: string;
  rename: (name: string) => Promise<ActionResult<null>>;
  onClose: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(currentName);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fieldId = 'shell-rename-name';

  const save = async () => {
    setSaving(true);
    try {
      const result = await rename(name);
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
        title="Rename workspace"
        alert
        describedBy={error ? `${fieldId}-error` : undefined}
        actions={
          <>
            <Button tone="quiet" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={() => void save()} disabled={saving}>
              Save name
            </Button>
          </>
        }
      >
        <Field
          label="Workspace name"
          id={fieldId}
          state={error ? 'error' : 'default'}
          error={error ?? undefined}
        >
          <input
            id={fieldId}
            className="pg-input"
            value={name}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${fieldId}-error` : undefined}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
      </Dialog>
    </>
  );
}
