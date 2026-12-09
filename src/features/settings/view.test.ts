import { describe, expect, it } from 'vitest';

import { renameFormState } from './view';

describe('renameFormState', () => {
  it('enables Save only when the name changed', () => {
    expect(renameFormState({ savedName: 'Bird Seed', name: 'Bird Seed', saving: false })).toEqual({
      changed: false,
      saveDisabled: true,
      revertName: 'Bird Seed',
    });
    expect(renameFormState({ savedName: 'Bird Seed', name: 'Birdbox', saving: false })).toEqual({
      changed: true,
      saveDisabled: false,
      revertName: 'Bird Seed',
    });
  });

  it('keeps Save off while the rename is in flight', () => {
    expect(
      renameFormState({ savedName: 'Bird Seed', name: 'Birdbox', saving: true }).saveDisabled,
    ).toBe(true);
  });

  it('lets an empty name reach the domain, which refuses it with its own words', () => {
    // An empty field is a change, so Save stays enabled and the action
    // returns WorkspaceNameEmptyError's line for the field to draw.
    const state = renameFormState({ savedName: 'Bird Seed', name: '', saving: false });
    expect(state).toEqual({
      changed: true,
      saveDisabled: false,
      revertName: 'Bird Seed',
    });
  });

  it('reverts to the saved name, not the edited one', () => {
    expect(
      renameFormState({ savedName: 'Bird Seed', name: 'Birdbox', saving: false }).revertName,
    ).toBe('Bird Seed');
  });
});
