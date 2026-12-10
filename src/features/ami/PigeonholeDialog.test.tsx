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
