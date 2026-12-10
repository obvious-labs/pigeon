/**
 * The destination words (CK-9): the row and the editor's select must name
 * the empty assignee the same way — Unassigned — including after a save,
 * which re-renders the row from goesToLabel and the dialog from the option
 * labels.
 */
import { describe, expect, it } from 'vitest';

import { goesToLabel } from './settings';
import { effectiveAutonomy, isReservedHole, reservedAutonomyFor } from './autonomy';

describe('reservedness from identity, not stored level (#247)', () => {
  it('maps the reserved slugs to their behaviors', () => {
    expect(reservedAutonomyFor('needs-a-human')).toBe('never');
    expect(reservedAutonomyFor('shooed')).toBe('no_reply');
    expect(reservedAutonomyFor('billing')).toBeNull();
    expect(isReservedHole('needs-a-human')).toBe(true);
    expect(isReservedHole('shooed')).toBe(true);
    expect(isReservedHole('billing')).toBe(false);
  });

  it('effectiveAutonomy overrides a legacy stored level on a reserved slug', () => {
    // The production finding: Trypigeon stored 'draft' on the reserved
    // holes before the server guard existed. The slug decides.
    expect(effectiveAutonomy('needs-a-human', 'draft_only')).toBe('never');
    expect(effectiveAutonomy('shooed', 'draft_only')).toBe('no_reply');
    expect(effectiveAutonomy('needs-a-human', 'send')).toBe('never');
  });

  it('effectiveAutonomy keeps an ordinary hole on its stored level', () => {
    expect(effectiveAutonomy('billing', 'draft_only')).toBe('draft_only');
    expect(effectiveAutonomy('how-to', 'send')).toBe('send');
  });

  it('refuses an unknown level on an ordinary hole loudly', () => {
    expect(() => effectiveAutonomy('billing', 'yolo')).toThrow(/unknown autonomy level/);
  });
});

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
