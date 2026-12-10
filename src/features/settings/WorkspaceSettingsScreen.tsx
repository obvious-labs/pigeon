'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { Button } from '@design/components/Button';
import { Card } from '@design/components/Card';
import { Field } from '@design/components/Field';
import { renameFormState } from './view';
import type { ActionResult } from '@/core/shared/action-result';
import './workspace-settings.css';

export interface WorkspaceSettingsScreenProps {
  /** The workspace's current name, prefilled. */
  currentName: string;
  /** The app edge's rename server action (W-49), passed down so features import no app code. */
  rename: (name: string) => Promise<ActionResult<null>>;
}

/**
 * The workspace settings screen: the tune prototype's rename-workspace
 * state as a page — title "Rename workspace", the "Workspace name" field
 * prefilled, actions "Save name" and "Cancel" (Cancel discards the edit).
 * It wires the account menu's rename action, so the same one organization
 * row is written and every screen re-renders with the new name (W-49).
 */
export function WorkspaceSettingsScreen({ currentName, rename }: WorkspaceSettingsScreenProps) {
  const router = useRouter();
  const [savedName, setSavedName] = useState(currentName);
  const [name, setName] = useState(currentName);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fieldId = 'settings-workspace-name';
  const form = renameFormState({ savedName, name, saving });

  const save = async () => {
    setSaving(true);
    try {
      const result = await rename(name);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setError(null);
      setSavedName(name);
      // The action revalidates the layout; the refresh picks the new name
      // up in the shell's menus too.
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="workspace-settings">
      <h1 className="pg-t-page">Rename workspace</h1>
      <Card>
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
        <div className="workspace-settings-actions">
          <Button
            tone="quiet"
            onClick={() => {
              setName(form.revertName);
              setError(null);
            }}
          >
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={form.saveDisabled}>
            Save name
          </Button>
        </div>
      </Card>
    </section>
  );
}
