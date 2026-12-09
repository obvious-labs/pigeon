/**
 * The workspace settings screen's form state, derived purely so the screen
 * stays presentational and the tests pin the behavior. The words the screen
 * draws are the tune prototype's rename-workspace state, exactly (Q-5).
 */

export interface RenameFormState {
  /** True when the field no longer matches the workspace's saved name. */
  changed: boolean;
  /** Save is off while a rename is in flight or nothing changed. */
  saveDisabled: boolean;
  /** The name Cancel reverts to: the workspace's saved name. */
  revertName: string;
}

export function renameFormState(input: {
  savedName: string;
  name: string;
  saving: boolean;
}): RenameFormState {
  const changed = input.name !== input.savedName;
  return {
    changed,
    // Saving an unchanged name would write a no-op; an empty name is a
    // change the domain refuses, so the field draws its error line.
    saveDisabled: input.saving || !changed,
    revertName: input.savedName,
  };
}
