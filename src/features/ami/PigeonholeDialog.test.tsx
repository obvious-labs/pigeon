/**
 * The edit dialog's reserved-hole contract (A-11, walked on the 2026-12-10
 * preview): a reserved hole — Shooed, Needs a human — used to render the
 * same Draft only / Ask first / Send segmented control as any other hole,
 * and its save then sent a real level the domain correctly refused, so
 * every edit of a reserved hole failed with the dialog still open. Now the
 * dialog shows the hole's chip word and no control to set, statically
 * pinned here (the suite renders with react-dom/server, no DOM):
 *
 * - A reserved hole's dialog shows its chip word (Never Ami / No reply)
 *   and never the segmented level options.
 * - A normal hole's dialog still offers the three levels.
 */
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: () => {} }),
  useRouterFinish: undefined,
}));

import { PigeonholeDialog } from './PigeonholeDialog';
import type { PigeonholeRowView } from './PigeonholeSettingsScreen';

const members = [{ id: 'm1', name: 'Wren Castellanos' }];

function holeWith(autonomyValue: string): PigeonholeRowView {
  return {
    id: 'hole-1',
    name: 'Needs a human',
    description: 'Contracts, legal questions, or anyone upset twice.',
    marker: 'bug',
    goesTo: 'Unassigned',
    autonomy: 'Never Ami',
    goesToValue: null,
    autonomyValue,
  };
}

const noop = () => {};
const noopAction = async () => ({ ok: true as const, data: null });

describe('the dialog action row (dialog directive, Dec 10 2026)', () => {
  // The dialog directive (DESIGN-SYSTEM.md, "Dialog forms and action rows";
  // BUILD-NOTES.md's handback from PR #184/#228): cancel/secondary left of
  // the primary, which sits rightmost. Pinned statically like
  // rename-workspace-dialog.test.tsx — DOM order is tab order.
  it('keeps Cancel left of Add pigeonhole on a new hole', () => {
    const markup = renderToStaticMarkup(
      <PigeonholeDialog
        hole={null}
        members={members}
        goesToOptions={[]}
        addPigeonhole={noopAction}
        editPigeonhole={noopAction}
        onClose={noop}
        onSaved={noop}
      />,
    );
    const cancel = markup.indexOf('>Cancel<');
    const add = markup.indexOf('>Add pigeonhole<');
    expect(cancel).toBeGreaterThan(-1);
    expect(add).toBeGreaterThan(cancel);
  });

  it('keeps Cancel left of Save pigeonhole on an edit', () => {
    const markup = renderToStaticMarkup(
      <PigeonholeDialog
        hole={holeWith('draft_only')}
        members={members}
        goesToOptions={[]}
        addPigeonhole={noopAction}
        editPigeonhole={noopAction}
        onClose={noop}
        onSaved={noop}
      />,
    );
    const cancel = markup.indexOf('>Cancel<');
    const save = markup.indexOf('>Save pigeonhole<');
    expect(cancel).toBeGreaterThan(-1);
    expect(save).toBeGreaterThan(cancel);
  });

  it("carries the Description sorting note in the field's helper line", () => {
    const markup = renderToStaticMarkup(
      <PigeonholeDialog
        hole={null}
        members={members}
        goesToOptions={[]}
        addPigeonhole={noopAction}
        editPigeonhole={noopAction}
        onClose={noop}
        onSaved={noop}
      />,
    );
    expect(markup).toContain('Ami sorts by this description');
    expect(markup).toContain('pg-field-hint');
    expect(markup).not.toContain('pigeonhole-settings-description-meta');
  });
});

describe('the edit dialog on a reserved hole (A-11)', () => {
  it('a reserved hole shows its chip word and no segmented control', () => {
    const markup = renderToStaticMarkup(
      <PigeonholeDialog
        hole={holeWith('never')}
        members={members}
        goesToOptions={[]}
        addPigeonhole={noopAction}
        editPigeonhole={noopAction}
        onClose={noop}
        onSaved={noop}
      />,
    );
    expect(markup).toContain('Never Ami');
    expect(markup).toContain('no autonomy level to set');
    expect(markup).not.toContain('Draft only');
    expect(markup).not.toContain('Ask first');
  });

  it("Shooed's No reply chip word renders the same way", () => {
    const markup = renderToStaticMarkup(
      <PigeonholeDialog
        hole={holeWith('no_reply')}
        members={members}
        goesToOptions={[]}
        addPigeonhole={noopAction}
        editPigeonhole={noopAction}
        onClose={noop}
        onSaved={noop}
      />,
    );
    expect(markup).toContain('No reply');
    expect(markup).not.toContain('Send');
  });

  it('a normal hole still offers the three levels', () => {
    const markup = renderToStaticMarkup(
      <PigeonholeDialog
        hole={holeWith('draft_only')}
        members={members}
        goesToOptions={[]}
        addPigeonhole={noopAction}
        editPigeonhole={noopAction}
        onClose={noop}
        onSaved={noop}
      />,
    );
    expect(markup).toContain('Draft only');
    expect(markup).toContain('Ask first');
    expect(markup).toContain('Send');
  });
});
