/**
 * The destination words (CK-9): the row and the editor's select must name
 * the empty assignee the same way — Unassigned — including after a save,
 * which re-renders the row from goesToLabel and the dialog from the option
 * labels.
 */
import { describe, expect, it } from 'vitest';

import { goesToLabel } from './settings';

describe('goesToLabel (CK-9)', () => {
  it('names the nobody destination Unassigned — the row and the select agree', () => {
    expect(goesToLabel('nobody', null)).toBe('Unassigned');
    expect(goesToLabel('nobody', 'Wren Castellanos')).toBe('Unassigned');
  });

  it('names a hole with no destination Unassigned too', () => {
    expect(goesToLabel(null, null)).toBe('Unassigned');
  });

  it('keeps the member and special destinations named', () => {
    expect(goesToLabel('ami', null)).toBe('Ami');
    expect(goesToLabel('everyone', null)).toBe('Everyone');
    expect(goesToLabel('page', null)).toBe('By page');
    expect(goesToLabel(null, 'Wren Castellanos')).toBe('Wren');
  });
});
